# ComfyUI Generation

[English](./README.md) | [한국어](./README.ko.md)

An independently maintained third-party extension for SillyTavern that uses ComfyUI workflows for image and video generation.

## Origin and status

This extension began as a copy of SillyTavern's built-in Stable Diffusion extension at `public/scripts/extensions/stable-diffusion`. It has since been adapted and modified as a separate extension under `public/scripts/extensions/third-party/comfyui-gen`, with ComfyUI-specific workflow options.

This is a personal, unofficial project. It is not an official SillyTavern extension and is not affiliated with or endorsed by the SillyTavern project.

## Installation

Place this repository's contents in `public/scripts/extensions/third-party/comfyui-gen` inside a SillyTavern installation.

## Image and video profiles

Choose **Image** or **Video** in the extension settings to edit that profile's generation options, prompt templates, and ComfyUI workflow. Duration is available only in the Video profile. The ComfyUI server connection settings are shared. Video generation requires the ComfyUI source.

On upgrade, existing shared generation settings and prompt templates are retained in the Video profile. The Image profile starts with the built-in Stable Diffusion image prompt templates and default generation settings.

LLM-generated image and video prompts are requested as JSON with a `prompt` string field. The extension extracts that field and uses it as the generation prompt.

The optional **Unload chat model before generation** setting unloads the active KoboldCpp or Ollama model after prompt generation and before ComfyUI starts. KoboldCpp requires its **Admin** and **Admin Directory** options; if an admin password is set, it must match the KoboldCpp API key saved in SillyTavern. Ollama is unloaded using its `keep_alive: 0` API option. The model remains unloaded after image/video generation and must be manually reloaded before chatting again. The setting is ignored when another text-generation API or generation source is active.

## License

This derivative work is distributed under the GNU Affero General Public License, version 3 (AGPL-3.0), consistent with the SillyTavern project it is based on. See [LICENSE](./LICENSE).

Upstream project: [SillyTavern](https://github.com/SillyTavern/SillyTavern).
