import type { OpenClawPluginApi } from "openclaw/plugin-sdk";
import { createNapcatChannel } from "./src/channel.js";

const plugin = {
  id: "napcat",
  name: "NapCat QQ",
  description: "OpenClaw NapCat QQ channel plugin via OneBot 11 WebSocket",
  register(api: OpenClawPluginApi) {
    const channel = createNapcatChannel();
    api.registerChannel(channel);
  },
};

export default plugin;
