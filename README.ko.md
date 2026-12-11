# ComfyUI Generation

[English](./README.md) | [한국어](./README.ko.md)

ComfyUI 워크플로를 사용해 이미지와 비디오를 생성하는 SillyTavern용 서드파티 확장입니다. 독립적으로 관리되는 프로젝트입니다.

## 출처 및 프로젝트 상태

이 확장은 SillyTavern 내장 Stable Diffusion 확장인 `public/scripts/extensions/stable-diffusion`을 복사해 시작했습니다. 이후 ComfyUI 전용 워크플로 옵션을 추가하고 수정하여 `public/scripts/extensions/third-party/comfyui-gen`에 별도의 확장으로 구성했습니다.

이 프로젝트는 개인이 관리하는 비공식 프로젝트입니다. 공식 SillyTavern 확장이 아니며, SillyTavern 프로젝트와 제휴하거나 공식 승인을 받은 프로젝트가 아닙니다.

## 설치

이 저장소의 파일을 SillyTavern 설치 폴더 안의 `public/scripts/extensions/third-party/comfyui-gen`에 넣으세요.

## 이미지 및 비디오 프로필

확장 설정에서 **Image** 또는 **Video**를 선택해 각 프로필의 생성 옵션, 프롬프트 템플릿, ComfyUI 워크플로를 편집할 수 있습니다. Duration 옵션은 Video 프로필에만 표시됩니다. ComfyUI 서버 연결 설정은 두 프로필이 공유합니다. 비디오 생성에는 ComfyUI 소스가 필요합니다.

업데이트 시 기존의 공용 생성 설정과 프롬프트 템플릿은 Video 프로필에 보존됩니다. Image 프로필은 내장 Stable Diffusion의 이미지 프롬프트 템플릿과 기본 생성 설정으로 시작합니다.

LLM이 생성하는 이미지 및 비디오 프롬프트는 `prompt` 문자열 필드를 포함한 JSON 형식으로 요청됩니다. 확장은 해당 필드만 추출해 생성 프롬프트로 사용합니다.

선택 사항인 **Unload chat model before generation** 설정은 프롬프트 생성이 끝난 뒤 ComfyUI 작업을 시작하기 전에 현재 KoboldCpp 또는 Ollama 모델을 언로드합니다. KoboldCpp는 **Admin** 및 **Admin Directory** 설정이 필요하며, Admin 비밀번호를 설정했다면 SillyTavern에 저장한 KoboldCpp API 키와 같은 값이어야 합니다. Ollama는 `keep_alive: 0` API 옵션으로 모델을 언로드합니다. 이미지/비디오 생성 후에도 모델은 언로드된 상태이므로 채팅을 계속하려면 직접 다시 로드해야 합니다. 다른 텍스트 생성 API 또는 생성 소스를 사용 중이면 이 설정은 적용되지 않습니다.

## 라이선스

이 파생 저작물은 기반이 된 SillyTavern 프로젝트와 동일하게 GNU Affero General Public License 버전 3(AGPL-3.0)에 따라 배포됩니다. 자세한 내용은 [LICENSE](./LICENSE)를 참고하세요.

상위 프로젝트: [SillyTavern](https://github.com/SillyTavern/SillyTavern).
