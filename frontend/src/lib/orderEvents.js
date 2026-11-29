import { api } from "./api";

// EventSource cannot send the bearer token used by cross-site sessions.
export function subscribeToOrders(onUpdate) {
  const controller = new AbortController();
  let timer;
  async function connect() {
    try {
      const token = localStorage.getItem("icepops_token");
      const response = await fetch(api.defaults.baseURL + "/orders/events", {
        credentials: "include", signal: controller.signal,
        headers: token ? { Authorization: "Bearer " + token } : {},
      });
      if ([401, 403].includes(response.status)) return;
      if (!response.ok || !response.body) throw new Error("Stream unavailable");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (!controller.signal.aborted) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let end;
        while ((end = buffer.indexOf("\n\n")) >= 0) {
          const lines = buffer.slice(0, end).split("\n");
          buffer = buffer.slice(end + 2);
          const data = lines.find(line => line.startsWith("data: "));
          if (data && lines.includes("event: order_update")) onUpdate(JSON.parse(data.slice(6)));
        }
      }
    } catch { /* Polling stays active during reconnects. */ }
    if (!controller.signal.aborted) timer = setTimeout(connect, 5000);
  }
  connect();
  return () => { clearTimeout(timer); controller.abort(); };
}
