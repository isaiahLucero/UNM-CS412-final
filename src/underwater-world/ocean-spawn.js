
(function () {
  const U = window.UnderwaterWorld;

  function createOceanSpawner(ocean, floorY = 0) {
    let creatures = [];
    let first = true;

    // Ocean depth
    const surfaceY = 40;
    const midY = (surfaceY + floorY) / 2;

    // Create 9 small fish
    for (let i = 0; i < 9; i++) {
      let fish = ocean.addAnglerfish(
        0, floorY + 4, 0, 0.45, i
      );

      creatures.push(fish);
    }

    // Create 8 squids
    for (let i = 0; i < 8; i++) {
      let squid = ocean.addSquid(
        0, floorY + 8, 0, 0.45, i
      );

      creatures.push(squid);
    }

    // Position creatures in deeper water
    function moveCreature(creature, subPos) {
      let angle = Math.random() * Math.PI * 2;
      let distance = 7 + Math.random() * 8;

      creature.x = subPos[0] + Math.cos(angle) * distance;
      creature.z = subPos[2] + Math.sin(angle) * distance;

      // Keep creatures below the middle of the ocean
      if (subPos[1] > midY) {
        creature.y = midY - 2 - Math.random() * 5;
      } else {
        creature.y = subPos[1] + (Math.random() - 0.5) * 5;
      }

      creature.y = Math.max(floorY + 3, creature.y);
      creature.y = Math.min(midY - 1, creature.y);
    }

    function update(subPos) {
      // Position creatures when scene starts
      if (first) {
        for (let creature of creatures) {
          moveCreature(creature, subPos);
        }

        first = false;
      }

      // Do not bring creatures toward surface
      if (subPos[1] > midY) {
        return;
      }

      for (let creature of creatures) {
        let dx = creature.x - subPos[0];
        let dz = creature.z - subPos[2];

        let distance = Math.sqrt(dx * dx + dz * dz);

        // Move creatures closer when submarine is deep
        if (distance > 22 ||
            Math.abs(creature.y - subPos[1]) > 8) {
          moveCreature(creature, subPos);
        }
      }
    }

    return { update };
  }

  U.createOceanSpawner = createOceanSpawner;
})();
