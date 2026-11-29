import { Plugin } from "obsidian";

export default class PatchworkPlugin extends Plugin {
  async onload() {
    console.log("Patchwork loaded");
  }

  onunload() {
    console.log("Patchwork unloaded");
  }
}
