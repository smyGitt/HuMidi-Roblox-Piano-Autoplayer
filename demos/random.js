const LCG_MULTIPLIER = 1664525;
const LCG_INCREMENT = 1013904223;
const LCG_MODULUS = 4294967296;

export const seeded = (count, seed) => {
  let value = seed;
  return Array.from({ length: count }, () => {
    value = (value * LCG_MULTIPLIER + LCG_INCREMENT) % LCG_MODULUS;
    return value / LCG_MODULUS;
  });
};
