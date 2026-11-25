                          
(function () {
  const U = window.UnderwaterWorld;

  // Objects for preview
  function placeOceanObjects(ocean) {

    // Anglerfish
    for (let i = 0; i < 9; i++) {
      ocean.addAnglerfish(-2 + i * 2, 0.65, -i, 0.8);
    }
    // Squids
     for (let i = 0; i < 6; i++) {
      ocean.addSquid(-2 + i * 2, 0.8, -i, 0.6, i);
    }
    // Corals
    for (let i = 0; i < 4; i++) {
      ocean.addCoral(-2.25 + i * 1.5, -1.2, 0, 0.6, (i % 2) + 1);
    }

    // Rocks
    for (let i = 0; i < 5; i++) {
      ocean.addRock(-1.6 + i * 1.6, -1.4, -0.5, 0.5);
    }

    // Amethyst
    for (let i = 0; i < 2; i++) {
      ocean.addAmethyst(-1.3 + i * 2, -1.35, 1, 0.6);
    }

    // Pyrite
    for (let i = 0; i < 2; i++) {
      ocean.addPyrite(-0.8 + i * 2.1, -1.35, 0.7, 0.6);
    }

    // Starfish
    for (let i = 0; i < 3; i++) {
      ocean.addStarfish(-1.8 + i * 1.8, -1.2, 1.3, 0.5);
    }
  }

  // Objects across the team ocean floor
  function placeOceanFloor(ocean, floorY) {

    // Add small random changes to each position
    function randomPosition(x, z, dx, dz) {
      return [
        x + dx + Math.random() * 3 - 1.5,
        z + dz + Math.random() * 3 - 1.5
      ];
    }

    // Spread groups across the ocean floor
    for (let x = -100; x <= 100; x += 40) {
      for (let z = -100; z <= 100; z += 40) {

        // Corals
        let p = randomPosition(x, z, 0, 0);
        ocean.addCoral(p[0], floorY, p[1], 1.8, 
          Math.random() < 0.5 ? 1 : 2);

        // Rocks
        let rockSpots = [
          [-8, -8],
          [8, -8],
          [-8, 8],
          [8, 8]
        ];

        for (let i = 0; i < 4; i++) {
          p = randomPosition(x, z, rockSpots[i][0], rockSpots[i][1]);
          ocean.addRock(p[0], floorY + 0.8, p[1], 1.8);
        }

        // Amethyst
        p = randomPosition(x, z, 0, -8);
        ocean.addAmethyst(p[0], floorY, p[1], 2.2);

        // Pyrite
        p = randomPosition(x, z, 0, 8);
        ocean.addPyrite(p[0], floorY, p[1], 2);

        // Starfish
        let starSpots = [
          [-8, 0],
          [8, 0],
          [0, 13]
        ];

        for (let i = 0; i < 3; i++) {
          p = randomPosition(x, z, starSpots[i][0], starSpots[i][1]);
          ocean.addStarfish(p[0], floorY + 0.05, p[1], 2.4);
        }
      }
    }
  }

  U.placeOceanObjects = placeOceanObjects;
  U.placeOceanFloor = placeOceanFloor;

})();
