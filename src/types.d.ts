// Type declarations for CSS modules
declare module "*.css" {
  const content: { [className: string]: string };
  export default content;
}

declare module "*.scss" {
  const content: { [className: string]: string };
  export default content;
}

// magvar ships no types. Only what prayer-engine.ts uses: the World Magnetic
// Model declination in degrees, positive where magnetic north is east of true.
declare module "magvar" {
  export function magvar(
    latitude: number,
    longitude: number,
    altitude?: number,
    when?: number | Date,
  ): number;
}
