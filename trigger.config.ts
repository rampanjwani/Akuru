import { defineConfig } from "@trigger.dev/sdk";
import { ffmpeg } from "@trigger.dev/build/extensions/core";
import { puppeteer } from "@trigger.dev/build/extensions/puppeteer";

export default defineConfig({
  project: process.env.TRIGGER_PROJECT_REF || "proj_maavmbhzjdxwtktfdyup",
  dirs: ["./src/trigger"],
  maxDuration: 900,
  build: {
    extensions: [puppeteer(), ffmpeg()],
  },
});
