import { readFileSync, writeFileSync } from "node:fs";

function replace(path, before, after) {
  const source = readFileSync(path, "utf8");
  const parts = source.split(before);
  if (parts.length !== 2) throw new Error("Deployment configuration anchor changed in " + path);
  writeFileSync(path, parts.join(after));
}

function httpsOrigin(value) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.origin !== value || url.username || url.password) {
    throw new Error("Expected a canonical HTTPS origin");
  }
  return url.origin;
}

switch (process.argv[2]) {
  case "accounts":
    replace("src/macros.ts", "export const apiPort = 1840;",
      'export const apiPort = Number(process.env.API_PORT ?? "1840");');
    replace("src/macros.ts", "export const wsPort = 2003;",
      'export const wsPort = Number(process.env.WS_PORT ?? "2004");');
    replace("src/server.ts", "port: wsPort,", 'port: wsPort,\n    hostname: "127.0.0.1",');
    replace("src/server.ts", "httpServer.listen(apiPort);", 'httpServer.listen(apiPort, "127.0.0.1");');
    const socketType = "ServerWebSocket<{ clientIp: string }>";
    replace("src/server.ts", "interface UserSocket extends ServerWebSocket {",
      "interface UserSocket extends " + socketType + " {");
    replace("src/components/user/UserSession.ts", "socket: ServerWebSocket;", "socket: " + socketType + ";");
    replace("src/components/user/UserSession.ts", "constructor(socket: ServerWebSocket)",
      "constructor(socket: " + socketType + ")");
    replace("src/server.ts", "serve({", "serve<{ clientIp: string }>({");
    replace("src/server.ts", "if (server.upgrade(req)) {",
      'if (server.upgrade(req, { data: { clientIp: req.headers.get("x-rivalium-client-ip") || "" } })) {');
    replace("src/networking/request/events/client/ReqClientLogin.ts",
      'const origin = (session.socket as any)?.remoteAddress ?? "unknown";',
      'const origin = session.socket?.data?.clientIp || session.socket?.remoteAddress || "unknown";');
    replace("src/api.ts", "const API = Express();",
      'const API = Express();\nAPI.set("trust proxy", "loopback");');
    replace("src/api.ts", "const allowedOrigins = ['https://rivalium.online', 'https://www.rivalium.online', 'https://admin.rivalium.online'];",
      'const allowedOrigins = (process.env.CORS_ORIGINS ?? "").split(",").map(origin => origin.trim()).filter(Boolean);');
    // Internal traffic has its own edge IP restriction and application secret.
    // Heartbeats must not consume the per-client public REST quota.
    replace("src/api.ts", "API.use(limiter);\nAPI.use(adminLimiter);",
      'API.use((req, res, next) => {\n    const pathname = req.path.toLowerCase();\n    if (pathname !== "/api/v1" && !pathname.startsWith("/api/v1/")) return next();\n    return (isAdminApi(req) ? adminLimiter : limiter)(req, res, next);\n});');
    break;
  case "website":
  case "admin": {
    const website = process.argv[2] === "website";
    const origin = httpsOrigin(process.env.PUBLIC_ACCOUNTS_ORIGIN);
    if (website) httpsOrigin(process.env.NEXT_PUBLIC_SITE_URL);
    replace(website ? "src/components/constant.ts" : "src/provider/provider.ts",
      "'https://accounts.rivalium.online/api/v1'", JSON.stringify(origin + "/api/v1"));
    break;
  }
  case "bot":
    break;
  default:
    throw new Error("Unknown service");
}
