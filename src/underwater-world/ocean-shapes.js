
(function () {

  function createCube() {
    const positions = new Float32Array([
      -1,-1,1,  1,-1,1,  1,1,1, -1,1,1,
       1,-1,-1, -1,-1,-1, -1,1,-1, 1,1,-1,
      -1,1,1,  1,1,1,  1,1,-1, -1,1,-1,
      -1,-1,-1, 1,-1,-1, 1,-1,1, -1,-1,1,
       1,-1,1, 1,-1,-1, 1,1,-1, 1,1,1,
      -1,-1,-1, -1,-1,1, -1,1,1, -1,1,-1
    ]);

    const sides = [
      [0,0,1], [0,0,-1], [0,1,0],
      [0,-1,0], [1,0,0], [-1,0,0]
    ];

    const normals = new Float32Array(
      sides.flatMap(n => [...n,...n,...n,...n])
    );

    const indices = new Uint16Array([
      0,1,2,0,2,3,
      4,5,6,4,6,7,
      8,9,10,8,10,11,
      12,13,14,12,14,15,
      16,17,18,16,18,19,
      20,21,22,20,22,23
    ]);

    return { positions, normals, indices };
  }

  function createSphere(longitude = 24, latitude = 16) {
    const p = [], n = [], ids = [];

    for (let j = 0; j <= latitude; j++) {
      let phi = j * Math.PI / latitude;

      for (let i = 0; i <= longitude; i++) {
        let a = i * 2 * Math.PI / longitude;
        let x = Math.sin(phi) * Math.cos(a);
        let y = Math.cos(phi);
        let z = Math.sin(phi) * Math.sin(a);

        p.push(x, y, z);
        n.push(x, y, z);
      }
    }

    for (let j = 0; j < latitude; j++) {
      for (let i = 0; i < longitude; i++) {
        let a = j * (longitude + 1) + i;
        let b = a + longitude + 1;

        ids.push(a,a+1,b, a+1,b+1,b);
      }
    }

    return {
      positions: new Float32Array(p),
      normals: new Float32Array(n),
      indices: new Uint16Array(ids)
    };
  }

  function createCylinder(segments = 32) {
    const p = [], n = [], ids = [];

    for (let i = 0; i <= segments; i++) {
      let a = i * 2 * Math.PI / segments;
      let x = Math.cos(a);
      let z = Math.sin(a);

      p.push(x,-1,z, x,1,z);
      n.push(x,0,z, x,0,z);
    }

    for (let i = 0; i < segments; i++) {
      let a = i * 2;
      ids.push(a,a+1,a+3, a,a+3,a+2);
    }

    for (let y of [-1,1]) {
      let center = p.length / 3;

      p.push(0,y,0);
      n.push(0,y,0);

      for (let i = 0; i <= segments; i++) {
        let a = i * 2 * Math.PI / segments;

        p.push(Math.cos(a),y,Math.sin(a));
        n.push(0,y,0);
      }

      for (let i = 1; i <= segments; i++) {
        if (y > 0) {
          ids.push(center,center+i+1,center+i);
        } else {
          ids.push(center,center+i,center+i+1);
        }
      }
    }

    return {
      positions: new Float32Array(p),
      normals: new Float32Array(n),
      indices: new Uint16Array(ids)
    };
  }

  function createCone(segments = 32) {
    const p = [], n = [], ids = [];

    for (let i = 0; i < segments; i++) {
      let a = i * 2 * Math.PI / segments;
      let b = (i+1) * 2 * Math.PI / segments;

      let ax = Math.cos(a);
      let az = Math.sin(a);
      let bx = Math.cos(b);
      let bz = Math.sin(b);

      let mid = (a+b)/2;
      let nx = Math.cos(mid);
      let nz = Math.sin(mid);
      let length = Math.hypot(2*nx,1,2*nz);

      let normal = [
        2*nx/length,
        1/length,
        2*nz/length
      ];

      let start = p.length/3;

      p.push(ax,-1,az, 0,1,0, bx,-1,bz);
      n.push(...normal,...normal,...normal);
      ids.push(start,start+1,start+2);

      start = p.length/3;

      p.push(0,-1,0, bx,-1,bz, ax,-1,az);
      n.push(0,-1,0, 0,-1,0, 0,-1,0);
      ids.push(start,start+1,start+2);
    }

    return {
      positions: new Float32Array(p),
      normals: new Float32Array(n),
      indices: new Uint16Array(ids)
    };
  }

  function createTriangle() {
    return {
      positions: new Float32Array([
        0,0,0,
        -0.7,0.5,0,
        -0.7,-0.5,0
      ]),
      normals: new Float32Array([
        0,0,1,
        0,0,1,
        0,0,1
      ]),
      indices: new Uint16Array([0,1,2])
    };
  }

  // Six-sided crystal with a pointed top
  function createCrystal() {
    const p = [], n = [], ids = [];

    function face(a, b, c) {
      let u = [
        b[0]-a[0],
        b[1]-a[1],
        b[2]-a[2]
      ];

      let v = [
        c[0]-a[0],
        c[1]-a[1],
        c[2]-a[2]
      ];

      let normal = [
        u[1]*v[2] - u[2]*v[1],
        u[2]*v[0] - u[0]*v[2],
        u[0]*v[1] - u[1]*v[0]
      ];

      let length = Math.hypot(...normal) || 1;

      normal = normal.map(value => value / length);

      let start = p.length / 3;

      p.push(...a,...b,...c);
      n.push(...normal,...normal,...normal);
      ids.push(start,start+1,start+2);
    }

    for (let i = 0; i < 6; i++) {
      let a = i * Math.PI / 3;
      let b = (i+1) * Math.PI / 3;

      let p1 = [
        0.5*Math.cos(a), 0, 0.5*Math.sin(a)
      ];

      let p2 = [
        0.5*Math.cos(b), 0, 0.5*Math.sin(b)
      ];

      let q1 = [p1[0], 0.70, p1[2]];
      let q2 = [p2[0], 0.70, p2[2]];

      face(p1, q1, p2);
      face(q1, q2, p2);
      face(q1, [0,1,0], q2);
      face([0,0,0], p1, p2);
    }

    return {
      positions: new Float32Array(p),
      normals: new Float32Array(n),
      indices: new Uint16Array(ids)
    };
  }

  window.UnderwaterWorld = window.UnderwaterWorld || {};

  window.UnderwaterWorld.geometry = {
    createCube,
    createSphere,
    createCylinder,
    createCone,
    createTriangle,
    createCrystal
  };
})();
