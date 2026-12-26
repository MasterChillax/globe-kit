/** The same meridian within [-180, 180). A map that was turned round gives longitudes beyond that. */
export const wrapLng = (lng: number): number => ((((lng + 180) % 360) + 360) % 360) - 180;
