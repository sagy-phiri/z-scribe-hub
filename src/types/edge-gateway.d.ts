// Allow shared edge-function regression tests to resolve the Deno npm specifier.
declare module "npm:@lovable.dev/ai-gateway" {
  export * from "@lovable.dev/ai-gateway";
}