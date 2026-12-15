/* Tiny offline GLB 2.0 viewer for Aphy Kids English.
 * Supports static triangle meshes with POSITION, optional NORMAL/COLOR_0 and indices.
 * Designed for our compact, vertex-coloured educational models; no CDN or network library.
 */
(function (global) {
  'use strict';

  const COMPONENTS = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 };
  const TYPE_SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

  function compile(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const message = gl.getShaderInfoLog(shader) || 'Shader compilation failed';
      gl.deleteShader(shader);
      throw new Error(message);
    }
    return shader;
  }

  function createProgram(gl) {
    const vs = `
      attribute vec3 aPosition;
      attribute vec3 aNormal;
      attribute vec4 aColor;
      uniform mat4 uMvp;
      uniform mat4 uModel;
      varying vec3 vNormal;
      varying vec4 vColor;
      void main() {
        gl_Position = uMvp * vec4(aPosition, 1.0);
        vNormal = mat3(uModel) * aNormal;
        vColor = aColor;
      }`;
    const fs = `
      precision mediump float;
      varying vec3 vNormal;
      varying vec4 vColor;
      void main() {
        vec3 n = normalize(vNormal);
        vec3 light = normalize(vec3(-0.35, 0.72, 0.90));
        float diffuse = max(dot(n, light), 0.0);
        float shade = 0.62 + diffuse * 0.38;
        gl_FragColor = vec4(vColor.rgb * shade, vColor.a);
      }`;
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vs));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || 'Shader link failed');
    }
    return program;
  }

  function mat4Multiply(a, b) {
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        out[c * 4 + r] = a[0 * 4 + r] * b[c * 4 + 0] +
          a[1 * 4 + r] * b[c * 4 + 1] +
          a[2 * 4 + r] * b[c * 4 + 2] +
          a[3 * 4 + r] * b[c * 4 + 3];
      }
    }
    return out;
  }

  function perspective(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2);
    const out = new Float32Array(16);
    out[0] = f / aspect; out[5] = f;
    out[10] = (far + near) / (near - far);
    out[11] = -1;
    out[14] = (2 * far * near) / (near - far);
    return out;
  }

  function lookAt(eye, center, up) {
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return v.map(x => x / l); };
    const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
    const z = norm(sub(eye, center));
    const x = norm(cross(up, z));
    const y = cross(z, x);
    return new Float32Array([
      x[0], y[0], z[0], 0,
      x[1], y[1], z[1], 0,
      x[2], y[2], z[2], 0,
      -x[0]*eye[0]-x[1]*eye[1]-x[2]*eye[2],
      -y[0]*eye[0]-y[1]*eye[1]-y[2]*eye[2],
      -z[0]*eye[0]-z[1]*eye[1]-z[2]*eye[2], 1
    ]);
  }

  function readAccessor(gltf, binary, index) {
    const accessor = gltf.accessors[index];
    if (!accessor || accessor.sparse) throw new Error('Unsupported GLB accessor');
    const view = gltf.bufferViews[accessor.bufferView];
    if (!view || view.buffer !== 0) throw new Error('Unsupported GLB buffer view');
    const count = accessor.count;
    const components = TYPE_SIZE[accessor.type];
    const bytes = COMPONENTS[accessor.componentType];
    if (!components || !bytes) throw new Error('Unsupported GLB attribute type');
    const stride = view.byteStride || components * bytes;
    const start = (view.byteOffset || 0) + (accessor.byteOffset || 0);
    const data = new DataView(binary);
    const output = new Float32Array(count * components);
    for (let i = 0; i < count; i++) {
      for (let c = 0; c < components; c++) {
        const offset = start + i * stride + c * bytes;
        let value;
        if (accessor.componentType === 5126) value = data.getFloat32(offset, true);
        else if (accessor.componentType === 5125) value = data.getUint32(offset, true);
        else if (accessor.componentType === 5123) value = data.getUint16(offset, true);
        else value = data.getUint8(offset);
        if (accessor.normalized && accessor.componentType === 5121) value /= 255;
        if (accessor.normalized && accessor.componentType === 5123) value /= 65535;
        output[i * components + c] = value;
      }
    }
    return { data: output, count, components };
  }

  function computeNormals(positions, indices) {
    const normals = new Float32Array(positions.length);
    for (let i = 0; i + 2 < indices.length; i += 3) {
      const ia = indices[i] * 3, ib = indices[i + 1] * 3, ic = indices[i + 2] * 3;
      const abx = positions[ib] - positions[ia], aby = positions[ib+1] - positions[ia+1], abz = positions[ib+2] - positions[ia+2];
      const acx = positions[ic] - positions[ia], acy = positions[ic+1] - positions[ia+1], acz = positions[ic+2] - positions[ia+2];
      const nx = aby*acz - abz*acy, ny = abz*acx - abx*acz, nz = abx*acy - aby*acx;
      for (const p of [ia, ib, ic]) { normals[p] += nx; normals[p+1] += ny; normals[p+2] += nz; }
    }
    for (let i = 0; i < normals.length; i += 3) {
      const len = Math.hypot(normals[i], normals[i+1], normals[i+2]) || 1;
      normals[i] /= len; normals[i+1] /= len; normals[i+2] /= len;
    }
    return normals;
  }

  function parseGlb(buffer) {
    const view = new DataView(buffer);
    if (view.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2) {
      throw new Error('This is not a GLB 2.0 file');
    }
    let offset = 12, json = null, binary = null;
    while (offset + 8 <= view.byteLength) {
      const length = view.getUint32(offset, true);
      const type = view.getUint32(offset + 4, true);
      offset += 8;
      if (offset + length > view.byteLength) throw new Error('Damaged GLB chunk');
      const chunk = buffer.slice(offset, offset + length);
      if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(chunk).replace(/[\u0000\s]+$/g, ''));
      if (type === 0x004e4942) binary = chunk;
      offset += length;
    }
    if (!json || !binary) throw new Error('GLB is missing a JSON or binary chunk');
    return { json, binary };
  }

  function buildGeometry(gltf, binary) {
    const positions = [], normals = [], colors = [], indices = [];
    let vertexBase = 0;
    for (const mesh of (gltf.meshes || [])) {
      for (const primitive of (mesh.primitives || [])) {
        if (primitive.mode !== undefined && primitive.mode !== 4) continue;
        const attrs = primitive.attributes || {};
        if (attrs.POSITION === undefined) continue;
        const p = readAccessor(gltf, binary, attrs.POSITION);
        const base = vertexBase;
        for (const v of p.data) positions.push(v);
        const c = attrs.COLOR_0 !== undefined ? readAccessor(gltf, binary, attrs.COLOR_0) : null;
        const n = attrs.NORMAL !== undefined ? readAccessor(gltf, binary, attrs.NORMAL) : null;
        const vertexCount = p.count;
        for (let i = 0; i < vertexCount; i++) {
          if (n) normals.push(n.data[i*3], n.data[i*3+1], n.data[i*3+2]);
          if (c) {
            const k = i * c.components;
            colors.push(c.data[k], c.data[k+1], c.data[k+2], c.components > 3 ? c.data[k+3] : 1);
          } else {
            const material = (gltf.materials || [])[primitive.material || 0];
            const factor = material && material.pbrMetallicRoughness && material.pbrMetallicRoughness.baseColorFactor || [0.95,0.65,0.35,1];
            colors.push(factor[0], factor[1], factor[2], factor[3]);
          }
        }
        let localIndices;
        if (primitive.indices !== undefined) localIndices = readAccessor(gltf, binary, primitive.indices).data;
        else localIndices = Array.from({length: vertexCount}, (_, i) => i);
        for (const idx of localIndices) indices.push(base + idx);
        vertexBase += vertexCount;
      }
    }
    if (!positions.length || !indices.length) throw new Error('No triangle mesh found in the GLB');
    const p = new Float32Array(positions);
    const i = (vertexBase > 65535) ? new Uint32Array(indices) : new Uint16Array(indices);
    const n = normals.length ? new Float32Array(normals) : computeNormals(p, i);
    return { positions: p, normals: n, colors: new Float32Array(colors), indices: i, indexType: i instanceof Uint32Array ? 'uint32' : 'uint16' };
  }

  function mount(canvas, url) {
    const gl = canvas.getContext('webgl', { alpha: true, antialias: true, depth: true }) || canvas.getContext('experimental-webgl');
    if (!gl) throw new Error('WebGL is not available on this device');
    const program = createProgram(gl);
    gl.useProgram(program);
    const locations = {
      position: gl.getAttribLocation(program, 'aPosition'),
      normal: gl.getAttribLocation(program, 'aNormal'),
      color: gl.getAttribLocation(program, 'aColor'),
      mvp: gl.getUniformLocation(program, 'uMvp'),
      model: gl.getUniformLocation(program, 'uModel')
    };

    const buffers = {};
    let indexCount = 0, indexType = gl.UNSIGNED_SHORT;
    let angle = 0, drag = false, pointerX = 0, lastTime = 0, raf = 0, disposed = false;
    let scaleX = 1, scaleY = 1;
    let modelMatrix = new Float32Array(16);

    function upload(data) {
      const make = (name, attribute, values, size) => {
        const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, values, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(attribute); gl.vertexAttribPointer(attribute, size, gl.FLOAT, false, 0, 0); buffers[name] = b;
      };
      make('position', locations.position, data.positions, 3);
      make('normal', locations.normal, data.normals, 3);
      make('color', locations.color, data.colors, 4);
      buffers.indices = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers.indices); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.indices, gl.STATIC_DRAW);
      indexCount = data.indices.length;
      if (data.indexType === 'uint32') {
        const extension = gl.getExtension('OES_element_index_uint');
        if (!extension) throw new Error('This device cannot render this model size');
        indexType = gl.UNSIGNED_INT;
      } else indexType = gl.UNSIGNED_SHORT;
    }

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
    }

    function draw(time) {
      if (disposed) return;
      resize();
      const dt = Math.min(0.05, (time - (lastTime || time)) / 1000); lastTime = time;
      if (!drag) angle += dt * 0.24;
      const c = Math.cos(angle), s = Math.sin(angle);
      modelMatrix = new Float32Array([c,0,-s,0, 0,1,0,0, s,0,c,0, 0,0,0,1]);
      const projection = perspective(0.72, canvas.width / canvas.height, 0.1, 50);
      const view = lookAt([0,0,3.25], [0,0,0], [0,1,0]);
      gl.uniformMatrix4fv(locations.mvp, false, mat4Multiply(mat4Multiply(projection, view), modelMatrix));
      gl.uniformMatrix4fv(locations.model, false, modelMatrix);
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
      gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.drawElements(gl.TRIANGLES, indexCount, indexType, 0);
      raf = requestAnimationFrame(draw);
    }

    const onDown = e => { drag = true; pointerX = e.clientX; canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId); };
    const onMove = e => { if (!drag) return; angle += (e.clientX - pointerX) * 0.012; pointerX = e.clientX; };
    const onUp = () => { drag = false; };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);

    const ready = fetch(url, { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error('Model file not found: ' + url); return r.arrayBuffer(); })
      .then(buffer => parseGlb(buffer)).then(({json,binary}) => buildGeometry(json,binary)).then(upload).then(() => { raf = requestAnimationFrame(draw); return true; });

    return {
      ready,
      dispose() {
        disposed = true; cancelAnimationFrame(raf);
        canvas.removeEventListener('pointerdown', onDown);
        canvas.removeEventListener('pointermove', onMove);
        canvas.removeEventListener('pointerup', onUp);
        canvas.removeEventListener('pointercancel', onUp);
        Object.keys(buffers).forEach(key => gl.deleteBuffer(buffers[key]));
        gl.deleteProgram(program);
      }
    };
  }

  global.AphyGLB = { mount };
})(window);
