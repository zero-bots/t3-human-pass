// The T3N SDK loads a WASM component; keep it out of the server bundle (docs: Next.js may break it).
export default { serverExternalPackages: ["@terminal3/t3n-sdk"] };
