
(function () {

  function multiply(a, b) {
    let r = new Float32Array(16);

    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        let sum = 0;

        for (let k = 0; k < 4; k++) {
          sum += a[k*4+i] * b[j*4+k];
        }

        r[j*4+i] = sum;
      }
    }

    return r;
  }

  function translate(x, y, z) {
    return new Float32Array([
      1,0,0,0,
      0,1,0,0,
      0,0,1,0,
      x,y,z,1
    ]);
  }

  function scale(x, y, z) {
    return new Float32Array([
      x,0,0,0,
      0,y,0,0,
      0,0,z,0,
      0,0,0,1
    ]);
  }

  function rotateX(a) {
    let c = Math.cos(a);
    let s = Math.sin(a);

    return new Float32Array([
      1,0,0,0,
      0,c,s,0,
      0,-s,c,0,
      0,0,0,1
    ]);
  }

  function rotateY(a) {
    let c = Math.cos(a);
    let s = Math.sin(a);

    return new Float32Array([
      c,0,-s,0,
      0,1,0,0,
      s,0,c,0,
      0,0,0,1
    ]);
  }

  function rotateZ(a) {
    let c = Math.cos(a);
    let s = Math.sin(a);

    return new Float32Array([
      c,s,0,0,
      -s,c,0,0,
      0,0,1,0,
      0,0,0,1
    ]);
  }

  function perspective(fov, aspect, near, far) {
    let f = 1 / Math.tan(fov/2);
    let nf = 1 / (near-far);

    return new Float32Array([
      f/aspect,0,0,0,
      0,f,0,0,
      0,0,(far+near)*nf,-1,
      0,0,2*far*near*nf,0
    ]);
  }

  function transformPoint(m, p) {
    let x = p[0];
    let y = p[1];
    let z = p[2];

    return [
      m[0]*x + m[4]*y + m[8]*z + m[12],
      m[1]*x + m[5]*y + m[9]*z + m[13],
      m[2]*x + m[6]*y + m[10]*z + m[14]
    ];
  }

  window.UnderwaterWorld = window.UnderwaterWorld || {};

  window.UnderwaterWorld.math = {
    multiply,
    translate,
    scale,
    rotateX,
    rotateY,
    rotateZ,
    perspective,
    transformPoint
  };
})();
