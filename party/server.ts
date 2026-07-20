// Cloudflare Worker entry: routes /parties/main/<room> WebSockets to that room's Durable Object.
import { routePartykitRequest } from "partyserver";
import { RoomServer } from "./room";

export { RoomServer };

type Env = {
  // Binding "Main" is served at /parties/main/…, the default party partysocket connects to
  Main: DurableObjectNamespace<RoomServer>;
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return (await routePartykitRequest(request, env)) ?? new Response("Not Found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
