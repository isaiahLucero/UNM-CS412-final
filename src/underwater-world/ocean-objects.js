
(function () {
  const U = window.UnderwaterWorld;
  const { multiply, translate, scale, rotateY, rotateZ } = U.math;

  function compose(...matrices) {
    let result = matrices[0];

    for (let i = 1; i < matrices.length; i++) {
      result = multiply(result, matrices[i]);
    }

    return result;
  }

  // Materials with colors
  function material(color, emission = 0) {
    return { color, emission };
  }

  const mouth = material([0.02, 0.01, 0.02]);
  const eye = material([0.45, 0.38, 0.24]);
  const pupil = material([0.02, 0.02, 0.02]);
  const teeth = material([0.86, 0.84, 0.74]);
  const lureStem = material([0.40, 0.30, 0.35]);
  const lureLight = material([0.70, 1.0, 0.85], 0.6);

  const stone = material([0.45, 0.45, 0.45]);
  const coralRed = material([0.55, 0.18, 0.22]);
  const coralGreen = material([0.12, 0.35, 0.18]);

  const purpleA = material([0.55, 0.34, 0.72]);
  const purpleB = material([0.75, 0.58, 0.90]);
  const goldA = material([0.94, 0.70, 0.16]);
  const goldB = material([0.72, 0.48, 0.10]);
  const orange = material([0.65, 0.24, 0.10]);

  function part(base, x, y, z, w, h, d) {
    return compose(
      base,
      translate(x, y, z),
      scale(w, h, d)
    );
  }

  function createOceanObjects() {
    const pieces = [];

    function add(mesh, mat, matrix) {
      pieces.push({ mesh, material: mat, matrix });
    }

    // Anglerfish
    function addAnglerfish(x, y, z, size = 1, phase = 0) {
      let home = { x: x, y: y, z: z };

      // Natural fish colors
      const fishColors = [
        [0.55, 0.30, 0.25],
        [0.30, 0.40, 0.55],
        [0.45, 0.35, 0.50],
        [0.55, 0.43, 0.28],
        [0.30, 0.48, 0.45],
        [0.48, 0.45, 0.42]
      ];

      const color = fishColors[
        Math.floor(phase) % fishColors.length
      ];

      const fishSkin = material(color);

      const fishHead = material(
        color.map(c => Math.min(1, c * 1.15))
      );

      const fishJaw = material(
        color.map(c => c * 0.85)
      );

      const fishFin = material(
        color.map(c => c * 0.7)
      );

      // Fish swims around its position
      function fish(t) {
        let angle = t * 0.4 + phase;

        let swimX = Math.cos(angle) * 2;
        let swimZ = Math.sin(angle) * 2;
        let swimY = Math.sin(t + phase) * 0.1;

        return compose(
          translate(
            home.x + swimX,
            home.y + swimY,
            home.z + swimZ
          ),
          rotateY(-angle - Math.PI / 2),
          scale(size, size, size)
        );
      }

      // Draw fish parts
      function fishPart(mesh, mat, x, y, z, w, h, d) {
        add(mesh, mat, t =>
          part(fish(t), x, y, z, w, h, d)
        );
      }

      // Body and head
      fishPart('sphere', fishSkin,
        -0.4, 0, 0, 1.0, 0.4, 0.42);

      fishPart('sphere', fishHead,
        0.35, 0.05, 0, 0.85, 0.62, 0.5);

            // Mouth and jaw
      fishPart('sphere', mouth,
        0.95, -0.25, 0, 0.34, 0.24, 0.28);

      fishPart('sphere', fishJaw,
        0.95, -0.46, 0, 0.37, 0.10, 0.30);

      // Eyes on both sides
      fishPart('sphere', eye,
        0.58, 0.29, 0.48, 0.10, 0.10, 0.07);

      fishPart('sphere', pupil,
        0.60, 0.29, 0.54, 0.045, 0.045, 0.03);

      fishPart('sphere', eye,
        0.58, 0.29, -0.48, 0.10, 0.10, 0.07);

      fishPart('sphere', pupil,
        0.60, 0.29, -0.54, 0.045, 0.045, 0.03);

      // Teeth on both sides
      for (let i = 0; i < 3; i++) {
        let tx = 0.85 + i * 0.11;

        for (let side of [-1, 1]) {
          // Upper teeth
          add('cone', teeth, t =>
            compose(
              fish(t),
              translate(tx, -0.18, side * 0.23),
              rotateZ(Math.PI),
              scale(0.045, 0.065, 0.045)
            )
          );

          // Lower teeth
          add('cone', teeth, t =>
            part(
              fish(t),
              tx, -0.37, side * 0.23,
              0.045, 0.065, 0.045
            )
          );
        }
      }


      // Fins
      fishPart('triangle', fishFin,
        -0.15, 0.53, 0, 0.68, 0.55, 1);

      // side fin - right
      fishPart('triangle', fishFin,
        -0.4, -0.2, 0.47, 0.6, 0.48, 1);

      // side fin - left
      fishPart('triangle', fishFin,
        -0.4, -0.2, -0.47, 0.6, 0.48, 1);

      // Moving tail
      function tail(t) {
        return compose(
          fish(t),
          translate(-1.25, 0, 0),
          rotateY(Math.sin(t * 3) * 0.4)
        );
      }

      add('sphere', fishFin, t =>
        part(
          tail(t),
          -0.15, 0, 0,
          0.32, 0.13, 0.13
        )
      );

      add('triangle', fishFin, t =>
        part(
          tail(t),
          -0.35, 0, 0,
          0.8, 0.8, 1
        )
      );

      // Moving lure
      function lure(t) {
        return compose(
          fish(t),
          translate(0.4, 0.65, 0),
          rotateZ(Math.sin(t * 2) * 0.2)
        );
      }

      add('cylinder', lureStem, t =>
        part(
          lure(t),
          0, 0.3, 0,
          0.025, 0.3, 0.025
        )
      );

      function tip(t) {
        return compose(
          lure(t),
          translate(0, 0.6, 0),
          rotateZ(-0.8)
        );
      }

      add('cylinder', lureStem, t =>
        part(
          tip(t),
          0, 0.2, 0,
          0.025, 0.2, 0.025
        )
      );

      add('sphere', lureLight, t =>
        part(
          tip(t),
          0, 0.42, 0,
          0.13, 0.13, 0.13
        )
      );

      return home;
    }

    // Squid
    function addSquid(x, y, z, size = 1, phase = 0) {
      let home = { x: x, y: y, z: z };

      const body = material([0.48, 0.26, 0.22]);
      const head = material([0.56, 0.32, 0.27]);
      const fin = material([0.40, 0.20, 0.18]);
      const arms = material([0.52, 0.29, 0.25]);
      const squidEye = material([0.85, 0.82, 0.72]);
      const squidPupil = material([0.04, 0.03, 0.03]);

      // Squid swimming movement
       function swim(t) {
       let angle = t * 0.4 + phase;

      let moveX = Math.cos(angle) * 2;
      let moveZ = Math.sin(angle) * 2;
      let moveY = Math.sin(t + phase) * 0.15;

        return compose(
          translate(
            home.x + moveX,
            home.y + moveY,
            home.z + moveZ
          ),
          rotateY(Math.sin(t * 0.4 + phase) * 0.25),
          scale(size, size, size)
        );
      }

      // Body
      add('sphere', body, t =>
        part(
          swim(t),
          -0.3, 0, 0,
          0.9, 0.3, 0.3
        )
      );

      // Pointed end
      add('cone', body, t =>
        compose(
          swim(t),
          translate(-1.1, 0, 0),
          rotateZ(Math.PI / 2),
          scale(0.3, 0.45, 0.3)
        )
      );

      // Head
      add('sphere', head, t =>
        part(
          swim(t),
          0.55, 0, 0,
          0.32, 0.25, 0.25
        )
      );

      // Eyes
      add('sphere', squidEye, t =>
        part(
          swim(t),
          0.58, 0.13, 0.24,
          0.07, 0.07, 0.04
        )
      );

      add('sphere', squidPupil, t =>
        part(
          swim(t),
          0.60, 0.13, 0.28,
          0.035, 0.035, 0.02
        )
      );

      // Moving fins
      for (let i = 0; i < 2; i++) {
        add('triangle', fin, t =>
          compose(
            swim(t),
            translate(-0.9, 0, i === 0 ? 0.3 : -0.3),
            rotateY(Math.sin(t * 2 + i) * 0.2),
            scale(0.45, 0.35, 0.5)
          )
        );
      }

      // Moving tentacles
      for (let i = 0; i < 8; i++) {
        let angle = i * Math.PI * 2 / 8;
        let ty = Math.sin(angle) * 0.12;
        let tz = Math.cos(angle) * 0.12;

        add('cylinder', arms, t =>
          compose(
            swim(t),
            translate(0.75, ty, tz),
            rotateZ(
              -Math.PI / 2 +
              Math.sin(t * 1.5 + phase + i) * 0.2
            ),
            translate(0, 0.4, 0),
            scale(0.025, 0.4, 0.025)
          )
        );
      }

      // Allows spawner to move squid
      return home;
    }

    // Coral branches
    function branch(base, length, width, angle, level, seed, mat) {
      let turn = compose(base, rotateZ(angle));

      add('cylinder', mat,
        part(
          turn,
          0, length / 2, 0,
          width, length / 2, width
        )
      );

      let end = compose(turn, translate(0, length, 0));

      if (level === 0) {
        add('sphere', mat,
          part(
            end, 0, 0, 0,
            width * 1.7,
            width * 1.7,
            width * 1.7
          )
        );
        return;
      }

      let bend = 0.13 * Math.sin(seed * 2.7);

      branch(
        end,
        length * 0.83,
        width * 0.77,
        bend,
        level - 1,
        seed + 1.4,
        mat
      );

      let side = (Math.sin(seed * 1.7) > 0 ? 1 : -1) *
        (0.52 + 0.20 * Math.abs(Math.cos(seed)));

      branch(
        end,
        length * 0.70,
        width * 0.66,
        side,
        level - 1,
        seed + 2.6,
        mat
      );
    }

    // Coral
    function addCoral(x, y, z, size = 1, kind = 1) {
      let color = kind === 1 ? coralRed : coralGreen;

      let base = compose(
        translate(x, y, z),
        scale(size, size, size)
      );

      add('cylinder', color,
        part(base, 0, 0.06, 0,
          0.05, 0.06, 0.05)
      );

      let top = compose(
        base,
        translate(0, 0.12, 0)
      );

      let angles = kind === 1
        ? [-0.65, -0.28, 0.10, 0.43, 0.79]
        : [-0.79, -0.43, -0.12, 0.32, 0.67];

      for (let i = 0; i < angles.length; i++) {
        branch(
          top,
          0.44,
          0.09,
          angles[i],
          3,
          i * 2.3 + kind * 1.2,
          color
        );
      }
    }

    // Rock
    function addRock(x, y, z, size = 1) {
      let rock = compose(
        translate(x, y, z),
        scale(size, size, size)
      );

      add('sphere', stone,
        part(rock, 0, 0, 0,
          1.0, 0.45, 0.75)
      );

      add('sphere', stone,
        part(rock, -0.45, -0.05, 0.1,
          0.55, 0.35, 0.55)
      );

      add('sphere', stone,
        part(rock, 0.45, -0.05, -0.1,
          0.50, 0.30, 0.50)
      );
    }

    // Amethyst
    function addAmethyst(x, y, z, size = 1) {
      let base = compose(
        translate(x, y, z),
        scale(size, size, size)
      );

      let crystals = [
        [0, 0, 0, 0.36, 0.85, 0],
        [-0.20, 0, 0.06, 0.27, 0.62, -0.18],
        [0.22, 0, 0, 0.30, 0.70, 0.20],
        [-0.34, 0, -0.08, 0.22, 0.46, -0.30],
        [0.34, 0, 0.12, 0.23, 0.50, 0.28],
        [0.08, 0, 0.25, 0.25, 0.55, 0.10],
        [-0.12, 0, 0.24, 0.20, 0.42, -0.12]
      ];

      for (let i = 0; i < crystals.length; i++) {
        let c = crystals[i];

        let matrix = compose(
          base,
          translate(c[0], c[1], c[2]),
          rotateZ(c[5]),
          scale(c[3], c[4], c[3])
        );

        let color = i % 2 === 0
          ? purpleA
          : purpleB;

        add('crystal', color, matrix);
      }
    }

    // Pyrite
    function addPyrite(x, y, z, size = 1) {
      let base = compose(
        translate(x, y, z),
        scale(size, size, size)
      );

      let cubes = [
        [0, 0.25, 0, 0.30, 0.12],
        [-0.27, 0.17, 0.03, 0.23, -0.14],
        [0.28, 0.18, -0.04, 0.24, 0.22],
        [0.04, 0.17, 0.26, 0.19, -0.18],
        [-0.12, 0.45, -0.10, 0.19, 0.27],
        [0.27, 0.39, -0.08, 0.15, -0.23]
      ];

      for (let i = 0; i < cubes.length; i++) {
        let c = cubes[i];

        let matrix = compose(
          base,
          translate(c[0], c[1], c[2]),
          rotateY(c[4]),
          rotateZ(c[4] / 2),
          scale(c[3], c[3], c[3])
        );

        let color = i % 2 === 0
          ? goldA
          : goldB;

        add('cube', color, matrix);
      }
    }

    // Starfish
    function addStarfish(x, y, z, size = 1) {
      let star = compose(
        translate(x, y, z),
        scale(size, size, size)
      );

      // Center
      add('sphere', orange,
        part(
          star,
          0, 0.04, 0,
          0.23, 0.06, 0.23
        )
      );

      // Five arms
      for (let i = 0; i < 5; i++) {
        let angle = i * Math.PI * 2 / 5;

        let arm = compose(
          star,
          rotateY(angle),
          translate(0.42, 0.04, 0),
          rotateZ(-Math.PI / 2),
          scale(0.20, 0.42, 0.20)
        );

        add('cone', orange, arm);
      }
    }

    // Draw all objects
    function forEachDrawable(t, draw) {
      for (let item of pieces) {
        let matrix = typeof item.matrix === 'function'
          ? item.matrix(t)
          : item.matrix;

        draw(item.mesh, matrix, item.material);
      }
    }

    return {
      addAnglerfish,
      addSquid,
      addCoral,
      addRock,
      addAmethyst,
      addPyrite,
      addStarfish,
      forEachDrawable
    };
  }

  U.createOceanObjects = createOceanObjects;
})();
