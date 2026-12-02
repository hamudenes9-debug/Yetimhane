/**
 * esbuild `.usdz` dosyalarını `dataurl` yükleyicisiyle içe aktarır;
 * TypeScript'in bunu tanıması için bildirim gerekiyor.
 */
declare module "*.usdz" {
  const url: string;
  export default url;
}
