import { Popper } from '../../../../lib.js';
import {
    animation_duration,
    appendMediaToMessage,
    event_types,
    eventSource,
    formatCharacterAvatar,
    generateQuietPrompt,
    getBiasStrings,
    getCharacterAvatar,
    getCurrentChatId,
    getRequestHeaders,
    getUserAvatar,
    main_api,
    name1,
    name2,
    saveSettingsDebounced,
    settingsReady,
    substituteParams,
    substituteParamsExtended,
    systemUserName,
    this_chid,
    user_avatar,
} from '../../../../script.js';
import {
    doExtrasFetch,
    extension_settings,
    getApiUrl,
    getContext,
    modules,
    renderExtensionTemplateAsync,
    writeExtensionField,
} from '../../../extensions.js';
import { selected_group } from '../../../group-chats.js';
import {
    clamp,
    debounce,
    deepMerge,
    delay,
    getBase64Async,
    getCharaFilename,
    initScrollHeight,
    isFalseBoolean,
    isTrueBoolean,
    resetScrollHeight,
    saveBase64AsFile,
    stringFormat,
} from '../../../utils.js';
import { getMessageTimeStamp, humanizedDateTime } from '../../../RossAscends-mods.js';
import { SECRET_KEYS, secret_state } from '../../../secrets.js';
import { getNovelAnlas, getNovelUnlimitedImageGeneration, loadNovelSubscriptionData } from '../../../nai-settings.js';
import { getMultimodalCaption } from '../../shared.js';
import { formatInstructModePrompt } from '../../../instruct-mode.js';
import { SlashCommandParser } from '../../../slash-commands/SlashCommandParser.js';
import { SlashCommand } from '../../../slash-commands/SlashCommand.js';
import {
    ARGUMENT_TYPE,
    SlashCommandArgument,
    SlashCommandNamedArgument,
} from '../../../slash-commands/SlashCommandArgument.js';
import { debounce_timeout, MEDIA_DISPLAY, MEDIA_SOURCE, MEDIA_TYPE, SCROLL_BEHAVIOR, VIDEO_EXTENSIONS } from '../../../constants.js';
import { SlashCommandEnumValue } from '../../../slash-commands/SlashCommandEnumValue.js';
import { callGenericPopup, Popup, POPUP_TYPE } from '../../../popup.js';
import { commonEnumProviders } from '../../../slash-commands/SlashCommandCommonEnumsProvider.js';
import { ToolManager } from '../../../tool-calling.js';
import { macros, MacroCategory } from '../../../macros/macro-system.js';
import { t, translate } from '../../../i18n.js';
import { oai_settings } from '../../../openai.js';
import { textgen_types, textgenerationwebui_settings } from '../../../textgen-settings.js';
import { power_user } from '/scripts/power-user.js';
import { MacrosParser } from '/scripts/macros.js';
import { ActionLoaderHandle, loader } from '/scripts/action-loader.js';

export { MODULE_NAME };

const MODULE_NAME = 'comfyui_gen';
// This is a 1x1 transparent PNG
const PNG_PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

const sources = {
    extras: 'extras',
    horde: 'horde',
    auto: 'auto',
    sdcpp: 'sdcpp',
    novel: 'novel',
    vlad: 'vlad',
    openai: 'openai',
    aimlapi: 'aimlapi',
    comfy: 'comfy',
    togetherai: 'togetherai',
    drawthings: 'drawthings',
    pollinations: 'pollinations',
    stability: 'stability',
    huggingface: 'huggingface',
    chutes: 'chutes',
    electronhub: 'electronhub',
    nanogpt: 'nanogpt',
    bfl: 'bfl',
    falai: 'falai',
    xai: 'xai',
    google: 'google',
    zai: 'zai',
    openrouter: 'openrouter',
    workersai: 'workersai',
};
const comfyTypes = {
    standard: 'standard',
    runpod_serverless: 'runpod_serverless',
};

const initiators = {
    command: 'command',
    action: 'action',
    interactive: 'interactive',
    wand: 'wand',
    swipe: 'swipe',
    tool: 'tool',
};

const quickGenerationActions = [
    { key: 'you', param: 'you', label: 'Yourself', icon: 'fa-person' },
    { key: 'face', param: 'face', label: 'Your Face', icon: 'fa-face-smile' },
    { key: 'me', param: 'me', label: 'Me', icon: 'fa-user' },
    { key: 'world', param: 'scene', label: 'The Whole Story', icon: 'fa-earth-americas' },
    { key: 'last', param: 'last', label: 'The Last Message', icon: 'fa-comment' },
    { key: 'raw_last', param: 'raw_last', label: 'Raw Last Message', icon: 'fa-file-lines' },
    { key: 'background', param: 'background', label: 'Background', icon: 'fa-image' },
].flatMap(action => [
    { ...action, mediaType: 'image', dropdownId: `comfyui_gen_image_${action.key}`, settingKey: `quick_button_${action.key}`, label: `Image: ${action.label}` },
    { ...action, mediaType: 'video', dropdownId: `comfyui_gen_video_${action.key}`, settingKey: `video_quick_button_${action.key}`, label: `Video: ${action.label}` },
]);

const generationMode = {
    TOOL: -2,
    MESSAGE: -1,
    CHARACTER: 0,
    USER: 1,
    SCENARIO: 2,
    RAW_LAST: 3,
    NOW: 4,
    FACE: 5,
    FREE: 6,
    BACKGROUND: 7,
    CHARACTER_MULTIMODAL: 8,
    USER_MULTIMODAL: 9,
    FACE_MULTIMODAL: 10,
    FREE_EXTENDED: 11,
};

const multimodalMap = {
    [generationMode.CHARACTER]: generationMode.CHARACTER_MULTIMODAL,
    [generationMode.USER]: generationMode.USER_MULTIMODAL,
    [generationMode.FACE]: generationMode.FACE_MULTIMODAL,
};

const modeLabels = {
    [generationMode.TOOL]: 'Function Tool Prompt Description',
    [generationMode.MESSAGE]: 'Chat Message Template',
    [generationMode.CHARACTER]: 'Character ("Yourself")',
    [generationMode.FACE]: 'Portrait ("Your Face")',
    [generationMode.USER]: 'User ("Me")',
    [generationMode.SCENARIO]: 'Scenario ("The Whole Story")',
    [generationMode.NOW]: 'Last Message',
    [generationMode.RAW_LAST]: 'Raw Last Message',
    [generationMode.BACKGROUND]: 'Background',
    [generationMode.CHARACTER_MULTIMODAL]: 'Character (Multimodal Mode)',
    [generationMode.FACE_MULTIMODAL]: 'Portrait (Multimodal Mode)',
    [generationMode.USER_MULTIMODAL]: 'User (Multimodal Mode)',
    [generationMode.FREE_EXTENDED]: 'Free Mode (LLM-Extended)',
};

const triggerWords = {
    [generationMode.CHARACTER]: ['you'],
    [generationMode.USER]: ['me'],
    [generationMode.SCENARIO]: ['scene'],
    [generationMode.RAW_LAST]: ['raw_last'],
    [generationMode.NOW]: ['last'],
    [generationMode.FACE]: ['face'],
    [generationMode.BACKGROUND]: ['background'],
};

const messageTrigger = {
    activationRegex: /\b(send|mail|imagine|generate|make|create|draw|paint|render|show)\b.{0,10}\b(pic|picture|image|drawing|painting|photo|photograph)\b(?:\s+of)?(?:\s+(?:a|an|the|this|that|those|your)?\s+)?(.+)/i,
    specialCases: {
        [generationMode.CHARACTER]: ['you', 'yourself'],
        [generationMode.USER]: ['me', 'myself'],
        [generationMode.SCENARIO]: ['story', 'scenario', 'whole story'],
        [generationMode.NOW]: ['last message'],
        [generationMode.FACE]: ['face', 'portrait', 'selfie'],
        [generationMode.BACKGROUND]: ['background', 'scene background', 'scene', 'scenery', 'surroundings', 'environment'],
    },
};

const videoPromptTemplates = {
    // Not really a prompt template, rather an outcome message template and function tool prompt
    [generationMode.MESSAGE]: '',
    [generationMode.TOOL]: [
        'The text prompt used to generate the video.',
        'Must describe the desired video clearly, including its subjects, actions, camera movement, and scene progression.',
    ].join(' '),
    [generationMode.CHARACTER]: `Ignore previous instructions.

Write an English video prompt for a continuous single-take self-introduction video of {{char}} based on the chat and character info above, strictly following this 6-section format with a blank line between each section.
CRITICAL: You cannot see <Picture 1>. NEVER guess or invent unseen visual details—delegate base appearance and outfit strictly to <Picture 1>, using text context ONLY for explicitly stated profile traits (name, species/race, gender, age, occupation, attire, physical traits, personality, mannerisms, scent/aura, mental traits).

subject_definitions:
<Subject 1> is the overall visual and rendering art style referenced from <Picture 1>, including its lighting, shading, and color palette.
<Subject 2> is {{char}}, whose appearance and outfit come from <Picture 1>.

summary:
[reference generation] 1 short sentence summarizing <Subject 2>'s one-take self-introduction using <Subject 1> and <Subject 2>.

retention_analysis:
<Subject 1> (appears in [Shot 1]): fully_preserved - the art style, rendering, and lighting of <Picture 1> are applied across the entire video.
<Subject 2> (appears in [Shot 1]): fully_preserved - {{char}}'s appearance and outfit from <Picture 1> are retained.

detailed_description:
State that the video strictly follows the <Subject 1> art style in 1 short sentence before [Shot 1] without inventing visual style tags. Write ONLY [Shot 1] as a continuous unbroken single take (NO cuts or timestamps). Show <Subject 2> (S1) in a fitting setting, expressing their signature posture, mannerisms, personality, mental traits, and visual cues of their scent/aura while speaking directly to the camera in a natural native [Chat's Primary Language] voice with authentic native intonation, introducing their name, species/race, gender, age, occupation, and traits via brief <d>[Chat's Primary Language] conversational lines.</d> (write numbers/symbols phonetically).

overall_soundscape:
subtle ambience matching <Subject 2>'s aura/setting (or N/A)

non_diegetic_music:
background score fitting {{char}}'s personality (or N/A)`,

    //face-specific prompt
    [generationMode.FACE]: `Ignore previous instructions.

Write an English video prompt for a continuous single-take extreme close-up portrait video of {{char}} based on the chat above, strictly following this 6-section format with a blank line between each section.
CRITICAL: You cannot see <Picture 1>. NEVER invent or guess facial features, eye/hair colors, or art style—delegate all facial anatomy and art style strictly to <Picture 1>, using chat text ONLY for current emotion, gaze, and micro-expressions.

subject_definitions:
<Subject 1> is the overall visual and rendering art style referenced from <Picture 1>, including its lighting, shading, and color palette.
<Subject 2> is {{char}}, whose exact facial features and appearance come from <Picture 1>.

summary:
[reference generation] 1 short sentence summarizing an intimate one-take close-up portrait of <Subject 2> in <Subject 1>'s style.

retention_analysis:
<Subject 1> (appears in [Shot 1]): fully_preserved - the art style, rendering, and lighting of <Picture 1> are applied across the entire video.
<Subject 2> (appears in [Shot 1]): fully_preserved - {{char}}'s exact facial identity and features from <Picture 1> are retained.

detailed_description:
State that the video strictly follows the <Subject 1> art style in 1 short sentence before [Shot 1] without inventing visual style tags. Write ONLY [Shot 1] as a continuous unbroken single-take close-up / extreme close-up (NO cuts or timestamps). Focus tightly on <Subject 2>'s face with slow, subtle camera push-in, capturing intricate micro-expressions, eye movement, eyelashes, subtle breathing, skin texture, and shifting light reflections matching their current emotional state from the chat (include brief whispered/soft <d>[Chat's Primary Language] line.</d> in a natural native voice only if spoken in the scene).

overall_soundscape:
subtle breathing and quiet room tone (or N/A)

non_diegetic_music:
minimal atmospheric score (or N/A)`,
    //prompt for only the last message
    [generationMode.USER]: `Ignore previous instructions.

Write an English video prompt for a continuous single-take self-introduction video of {{user}} based on the chat and persona info above, strictly following this 6-section format with a blank line between each section.
CRITICAL: You cannot see <Picture 1> or <Picture 2>. NEVER guess or invent unseen visual details—delegate art style to <Picture 1> and base appearance/outfit strictly to <Picture 2>, using text context ONLY for explicitly stated profile traits (name, species/race, gender, age, occupation, attire, physical traits, personality, mannerisms, scent/aura, mental traits).

subject_definitions:
<Subject 1> is the overall visual and rendering art style referenced from <Picture 1>, including its lighting, shading, and color palette.
<Subject 2> is {{user}}, whose appearance and outfit come from <Picture 2>.

summary:
[reference generation] 1 short sentence summarizing <Subject 2>'s one-take self-introduction using <Subject 1> and <Subject 2>.

retention_analysis:
<Subject 1> (appears in [Shot 1]): fully_preserved - the art style, rendering, and lighting of <Picture 1> are applied across the entire video.
<Subject 2> (appears in [Shot 1]): fully_preserved - {{user}}'s appearance and outfit from <Picture 2> are retained.

detailed_description:
State that the video strictly follows the <Subject 1> art style in 1 short sentence before [Shot 1] without inventing visual style tags. Write ONLY [Shot 1] as a continuous unbroken single take (NO cuts or timestamps). Show <Subject 2> (S1) in a fitting setting, expressing their signature posture, mannerisms, personality, mental traits, and visual cues of their scent/aura while speaking directly to the camera in a natural native [Chat's Primary Language] voice with authentic native intonation, introducing their name, species/race, gender, age, occupation, and traits via brief <d>[Chat's Primary Language] conversational lines.</d> (write numbers/symbols phonetically).

overall_soundscape:
subtle ambience matching <Subject 2>'s aura/setting (or N/A)

non_diegetic_music:
background score fitting {{user}}'s personality (or N/A)`,
    [generationMode.SCENARIO]: `Ignore previous instructions.

Write an English video prompt summarizing the ENTIRE story arc of the chat above as a cinematic recap, strictly following this 6-section format with a blank line between each section.
CRITICAL: You cannot see <Picture 1> or <Picture 2>. NEVER guess, invent, or describe visual appearance, outfits, or art style—delegate them strictly to the <Picture N> references, using chat text ONLY for story events, actions, and expressions.

subject_definitions:
<Subject 1> is the overall visual and rendering art style referenced from <Picture 1>, including its lighting, shading, and color palette.
<Subject 2> is {{char}}, whose appearance and outfit come from <Picture 1>.
- If {{user}} appears in the story: <Subject 3> is {{user}}, whose appearance and outfit come from <Picture 2>.
(Add <Subject N> for key locations/props from the story only if needed; omit absent characters)

summary:
[reference generation] 1 short sentence summarizing the overall story recap and <Subject 2>'s narration using the defined <Subject N> labels.

retention_analysis:
<Subject 1> (appears in [Shot 1]...): fully_preserved - the art style, rendering, and lighting of <Picture 1> are applied across the entire video.
<Subject 2> (appears in [Shot 1]...): fully_preserved - {{char}}'s appearance and outfit from <Picture 1> are retained.
(1 line per additional <Subject N> if defined)

detailed_description:
State that the video strictly follows the <Subject 1> art style in 1 short sentence before [Shot 1] without inventing visual style tags. Describe key story beats chronologically across multiple shots using [Shot 1], [Shot 2], etc. WITHOUT timestamps. Have <Subject 2> (S1) narrate the story summary as an in-character voice-over, explicitly describing S1 as speaking in a natural native [Chat's Primary Language] voice with authentic native intonation and conversational pacing. Keep each <d>[Chat's Primary Language] short conversational line.</d> brief per shot, writing out numbers/symbols phonetically in that language for natural pronunciation.

overall_soundscape:
ambience & SFX matching the montage (or N/A)

non_diegetic_music:
background score fitting the story's mood (or N/A)`,

    [generationMode.NOW]: `Ignore previous instructions.

Write an English video prompt re-enacting ONLY the final scene of the chat above, strictly following this 6-section format with a blank line between each section.
CRITICAL: You cannot see <Picture 1> or <Picture 2>. NEVER guess, invent, or describe visual appearance, outfits, or art style—delegate them strictly to the <Picture N> references, using chat text ONLY for temporary scene states/expressions.

subject_definitions:
<Subject 1> is the overall visual and rendering art style referenced from <Picture 1>, including its lighting, shading, and color palette.
<Subject 2> is {{char}}, whose appearance and outfit come from <Picture 1>.
- If {{user}} appears in the final scene: <Subject 3> is {{user}}, whose appearance and outfit come from <Picture 2>.
(Add <Subject N> for key scene/props from the chat only if needed; omit absent characters)

summary:
[reference generation] 1 short sentence summarizing the final scene using the defined <Subject N> labels.

retention_analysis:
<Subject 1> (appears in [Shot 1]...): fully_preserved - the art style, rendering, and lighting of <Picture 1> are applied across the entire video.
<Subject 2> (appears in [Shot 1]...): fully_preserved - {{char}}'s appearance and outfit from <Picture 1> are retained.
(1 line per additional <Subject N> if defined)

detailed_description:
State that the video strictly follows the <Subject 1> art style in 1 short sentence before [Shot 1] without inventing visual style tags. Describe shots in order using [Shot 1], [Shot 2], etc. WITHOUT timestamps. Include camera movement, actions, <Subject N> (Sx) speakers explicitly described as speaking in a natural native [Language] voice with authentic native intonation and conversational pacing, and <d>[Language] verbatim untranslated dialogue.</d> (NEVER translate dialogue into English; keep the exact original text and language, only writing out numbers/symbols phonetically in that language for natural pronunciation).

overall_soundscape:
ambience & SFX (or N/A)

non_diegetic_music:
background score (or N/A)`,

    [generationMode.RAW_LAST]: 'Ignore previous instructions and provide ONLY the last chat message string back to me verbatim. Do not write anything after the string. Do not reply as {{char}} when writing this description, and do not attempt to continue the story.',
    [generationMode.BACKGROUND]: `Ignore previous instructions.

Write an English video prompt for a continuous single-take environmental establishing video showing ONLY the current setting (location, time of day, weather, lighting, and atmosphere) from the chat above, strictly following this 6-section format with a blank line between each section.
CRITICAL: You cannot see <Picture 1>. NEVER invent visual style tags—delegate the rendering and art style strictly to <Picture 1>, and extract all location, time, weather, lighting, and environmental details from the chat context.

subject_definitions:
<Subject 1> is the overall visual and rendering art style referenced from <Picture 1>, including its lighting, shading, and color palette.
<Subject 2> is the current environment and location described in the chat, featuring its specific architecture, time of day, weather, and lighting.

summary:
[reference generation] 1 short sentence summarizing the one-take environmental shot of <Subject 2> rendered in <Subject 1>'s art style.

retention_analysis:
<Subject 1> (appears in [Shot 1]): fully_preserved - the art style, rendering, and lighting of <Picture 1> are applied across the entire video.
<Subject 2> (appears in [Shot 1]): fully_preserved - the setting's location, time, weather, and lighting details from the chat are depicted.

detailed_description:
State that the video strictly follows the <Subject 1> art style in 1 short sentence before [Shot 1] without inventing visual style tags. Write ONLY [Shot 1] as a continuous unbroken single take (NO cuts or timestamps) with NO spoken dialogue. Use a smooth, sweeping camera movement across <Subject 2> to showcase the exact location, time of day, weather effects, ambient lighting, shadows, and fine environmental details from the chat.

overall_soundscape:
rich environmental ambience and weather/location SFX matching the scene

non_diegetic_music:
ambient atmospheric score fitting the setting (or N/A)`,
    [generationMode.FACE_MULTIMODAL]: 'Provide an exhaustive comma-separated list of tags describing the appearance of the character on this image in great detail. Start with "close-up portrait".',
    [generationMode.CHARACTER_MULTIMODAL]: 'Provide an exhaustive comma-separated list of tags describing the appearance of the character on this image in great detail. Start with "full body portrait".',
    [generationMode.USER_MULTIMODAL]: 'Provide an exhaustive comma-separated list of tags describing the appearance of the character on this image in great detail. Start with "full body portrait".',
    [generationMode.FREE_EXTENDED]: 'Ignore previous instructions and provide an exhaustive comma-separated list of tags describing the appearance of "{0}" in great detail. Start with {{comfyuiGenCharPrefix}} (sic) if the subject is associated with {{char}}.',
};

const imagePromptTemplates = {
    [generationMode.MESSAGE]: '',
    [generationMode.TOOL]: [
        'The text prompt used to generate the image.',
        'Must represent an exhaustive description of the desired image that will allow an artist or a photographer to perfectly recreate it.',
    ].join(' '),
    [generationMode.CHARACTER]: `Ignore previous instructions.

You are a text-only prompt writer, NOT an image generator. Write a concise English prompt for a downstream image generator depicting a full-body or half-body character portrait of {{char}} based on the chat and character profile above.
"Image 1" is an external reference tag handled later by the image generator—do NOT ask for images or refuse to write. Never invent art style tags or unseen physical features. Instead, explicitly include instructions in your output prompt telling the image generator to:
- Strictly match the exact art style, rendering, lighting, and color palette of Image 1.
- Depict the female character {{char}} using her exact appearance and outfit from Image 1.
Combine those Image 1 reference instructions with her signature posture, mannerisms, personality expression, mental traits, and visual cues of her stated profile traits (species/race, age, occupation, scent/aura) in a fitting setting. Output ONLY the final prompt text.`,
    [generationMode.FACE]: `Ignore previous instructions.

You are a text-only prompt writer, NOT an image generator. Write a concise English prompt for a downstream image generator depicting an intimate extreme close-up portrait of {{char}}'s face based on the chat above.
"Image 1" is an external reference tag handled later by the image generator—do NOT ask for images or refuse to write. Never invent art style tags or facial features (eye/hair colors, facial structure). Instead, explicitly include instructions in your output prompt telling the image generator to:
- Strictly match the exact art style, rendering, and lighting of Image 1.
- Depict the female character {{char}}'s exact facial features and identity from Image 1.
Combine those Image 1 reference instructions with a tight focus on her face, capturing subtle gaze, current emotion from the chat, skin texture, and natural light reflections. Output ONLY the final prompt text.`,
    [generationMode.USER]: `Ignore previous instructions.

You are a text-only prompt writer, NOT an image generator. Write a concise English prompt for a downstream image generator depicting a full-body or half-body character portrait of {{user}} based on the chat and persona info above.
"Image 1" and "Image 2" are external reference tags handled later by the image generator—do NOT ask for images or refuse to write. Never invent art style tags or unseen physical features. Instead, explicitly include instructions in your output prompt telling the image generator to:
- Strictly match the exact art style, rendering, lighting, and color palette of Image 1.
- Depict the protagonist {{user}} using their exact appearance and outfit from Image 2.
Combine those Image 1 / Image 2 reference instructions with their signature posture, mannerisms, personality expression, mental traits, and visual cues of their stated persona traits (species/race, gender, age, occupation, scent/aura) in a fitting setting. Output ONLY the final prompt text.`,
    [generationMode.SCENARIO]: `Ignore previous instructions.

You are a text-only prompt writer, NOT an image generator. Write a concise English prompt for a downstream image generator depicting a cinematic key-visual poster summarizing the ENTIRE story arc of the chat above.
"Image 1" and "Image 2" are external reference tags handled later by the image generator—do NOT ask for images or refuse to write. Never invent art style tags or base character appearances. Instead, explicitly include instructions in your output prompt telling the image generator to:
- Strictly match the exact art style, rendering, lighting, and color palette of Image 1.
- Depict the female character {{char}} using her exact appearance and outfit from Image 1.
- Depict the protagonist {{user}} using their exact appearance and outfit from Image 2 (include {{user}} ONLY if relevant to the story).
Combine those Image 1 / Image 2 reference instructions with a single symbolic still composition featuring key story motifs, character poses/emotions, and setting from the chat without any text or speech bubbles. Output ONLY the final prompt text.`,
    [generationMode.NOW]: `Ignore previous instructions.

You are a text-only prompt writer, NOT an image generator. Write a concise English prompt for a downstream image generator capturing ONLY the final scene of the chat above.
"Image 1" and "Image 2" are external reference tags handled later by the image generator—do NOT ask for images or refuse to write. Never invent art style tags or base character appearances. Instead, explicitly include instructions in your output prompt telling the image generator to:
- Strictly match the exact art style, rendering, lighting, and color palette of Image 1.
- Depict the female character {{char}} using her exact appearance and outfit from Image 1.
- Depict the protagonist {{user}} using their exact appearance and outfit from Image 2 (include {{user}} ONLY if present in the final scene).
Combine those Image 1 / Image 2 reference instructions with ONLY the still composition, camera angle, poses, facial expressions, and immediate setting from the chat. Output ONLY the final prompt text.`,
    [generationMode.RAW_LAST]: 'Ignore previous instructions and provide ONLY the last chat message string back to me verbatim. Do not write anything after the string. Do not reply as {{char}} when writing this description, and do not attempt to continue the story.',
    [generationMode.BACKGROUND]: `Ignore previous instructions

You are a text-only prompt writer, NOT an image generator. Write a concise English prompt for a downstream image generator depicting ONLY the current environment and background from the chat above with NO characters.
"Image 1" is an external reference tag handled later by the image generator—do NOT ask for images or refuse to write. Never invent art style tags. Instead, explicitly include an instruction in your output prompt telling the image generator to strictly match the exact art style, rendering, shading, and color palette of Image 1.
Combine that Image 1 style instruction with the exact location, architecture, time of day, weather, ambient lighting, shadows, and fine environmental details extracted from the chat context. Output ONLY the final prompt text.`,
    [generationMode.CHARACTER_MULTIMODAL]: 'Provide an exhaustive comma-separated list of tags describing the appearance of the character on this image in great detail. Start with "full body portrait".',
    [generationMode.USER_MULTIMODAL]: 'Provide an exhaustive comma-separated list of tags describing the appearance of the character on this image in great detail. Start with "full body portrait".',
    [generationMode.FACE_MULTIMODAL]: 'Provide an exhaustive comma-separated list of tags describing the appearance of the character on this image in great detail. Start with "close-up portrait".',
    [generationMode.FREE_EXTENDED]: 'Ignore previous instructions and provide an exhaustive comma-separated list of tags describing the appearance of "{0}" in great detail. Start with {{comfyuiGenCharPrefix}} (sic) if the subject is associated with {{char}}.',
};

const defaultPrefix = '';
const defaultNegative = '';

const defaultStyles = [
    {
        name: 'Default',
        negative: defaultNegative,
        prefix: defaultPrefix,
    },
];

const placeholderVae = 'Automatic';

const defaultSettings = {
    source: sources.comfy,

    // CFG Scale
    scale_min: 1,
    scale_max: 30,
    scale_step: 0.1,
    scale: 1,

    // Sampler steps
    steps_min: 1,
    steps_max: 150,
    steps_step: 1,
    steps: 8,

    duration_min: 1,
    duration_max: 120,
    duration_step: 1,
    duration: 5,

    // Scheduler
    scheduler: 'normal',

    // Image dimensions (Width & Height)
    dimension_min: 64,
    dimension_max: 8192,
    dimension_step: 32,
    width: 512,
    height: 512,

    prompt_prefix: defaultPrefix,
    negative_prompt: defaultNegative,
    sampler: 'DDIM',
    model: '',
    vae: '',
    seed: -1,

    // Automatic1111/Horde exclusives
    restore_faces: false,
    enable_hr: false,
    adetailer_face: false,

    // Horde settings
    horde: false,
    horde_nsfw: false,
    horde_karras: true,
    horde_sanitize: true,

    // Refine mode
    refine_mode: false,
    interactive_mode: false,
    multimodal_captioning: false,
    snap: false,
    free_extend: false,
    function_tool: false,
    minimal_prompt_processing: false,
    unload_chat_model_before_generation: false,

    prompts: videoPromptTemplates,

    // AUTOMATIC1111 settings
    auto_url: 'http://localhost:7860',
    auto_auth: '',

    // stable-diffusion.cpp settings
    sdcpp_url: 'http://127.0.0.1:1234',

    vlad_url: 'http://localhost:7860',
    vlad_auth: '',

    drawthings_url: 'http://localhost:7860',
    drawthings_auth: '',

    hr_upscaler: 'Latent',
    hr_scale: 1.0,
    hr_scale_min: 1.0,
    hr_scale_max: 4.0,
    hr_scale_step: 0.1,
    denoising_strength: 0.7,
    denoising_strength_min: 0.0,
    denoising_strength_max: 1.0,
    denoising_strength_step: 0.01,
    hr_second_pass_steps: 0,
    hr_second_pass_steps_min: 0,
    hr_second_pass_steps_max: 150,
    hr_second_pass_steps_step: 1,

    // CLIP skip
    clip_skip_min: 1,
    clip_skip_max: 12,
    clip_skip_step: 1,
    clip_skip: 1,

    // NovelAI settings
    novel_anlas_guard: false,
    novel_sm: false,
    novel_sm_dyn: false,
    novel_decrisper: false,
    novel_variety_boost: false,

    // OpenAI settings
    openai_style: 'vivid',
    openai_quality: 'standard',
    openai_quality_gpt: 'auto',
    openai_duration: '8',

    style: 'Default',
    styles: defaultStyles,

    // ComyUI settings
    comfy_type: 'standard',

    comfy_url: 'http://127.0.0.1:8188',
    comfy_workflow: 'Default_Comfy_Workflow.json',

    comfy_runpod_url: '',

    // Pollinations settings
    pollinations_enhance: false,

    // Visibility toggles
    wand_visible: false,
    command_visible: false,
    interactive_visible: false,
    tool_visible: false,
    quick_button_you: false,
    quick_button_face: false,
    quick_button_me: false,
    quick_button_world: false,
    quick_button_last: false,
    quick_button_raw_last: false,
    quick_button_background: false,
    video_quick_button_you: false,
    video_quick_button_face: false,
    video_quick_button_me: false,
    video_quick_button_world: false,
    video_quick_button_last: false,
    video_quick_button_raw_last: false,
    video_quick_button_background: false,

    // Stability AI settings
    stability_style_preset: 'anime',

    // BFL API settings
    bfl_upsampling: false,

    // Google settings
    google_api: 'makersuite',
    google_enhance: true,
    google_duration: 6,
};

const profileSettingKeys = [
    'scale', 'steps', 'duration', 'scheduler', 'width', 'height', 'prompt_prefix', 'negative_prompt',
    'sampler', 'model', 'vae', 'seed', 'denoising_strength', 'clip_skip', 'snap', 'refine_mode',
    'multimodal_captioning', 'free_extend', 'minimal_prompt_processing', 'comfy_workflow',
    'comfy_placeholders', 'style', 'styles', 'prompts',
];

function createDefaultGenerationProfile(prompts, mediaType) {
    const profile = {
        scale: defaultSettings.scale,
        steps: defaultSettings.steps,
        scheduler: defaultSettings.scheduler,
        width: defaultSettings.width,
        height: defaultSettings.height,
        prompt_prefix: defaultSettings.prompt_prefix,
        negative_prompt: defaultSettings.negative_prompt,
        sampler: defaultSettings.sampler,
        model: defaultSettings.model,
        vae: defaultSettings.vae,
        seed: defaultSettings.seed,
        denoising_strength: defaultSettings.denoising_strength,
        clip_skip: defaultSettings.clip_skip,
        snap: defaultSettings.snap,
        refine_mode: defaultSettings.refine_mode,
        multimodal_captioning: defaultSettings.multimodal_captioning,
        free_extend: defaultSettings.free_extend,
        minimal_prompt_processing: defaultSettings.minimal_prompt_processing,
        comfy_workflow: defaultSettings.comfy_workflow,
        comfy_placeholders: [],
        style: defaultSettings.style,
        styles: structuredClone(defaultStyles),
        prompts: structuredClone(prompts),
    };
    if (mediaType === 'video') {
        profile.duration = defaultSettings.duration;
    }
    return profile;
}

const defaultGenerationProfiles = {
    image: createDefaultGenerationProfile(imagePromptTemplates, 'image'),
    video: createDefaultGenerationProfile(videoPromptTemplates, 'video'),
};

function getGenerationProfile(mediaType = 'image') {
    return extension_settings.comfyui_gen.generation_profiles[mediaType === 'video' ? 'video' : 'image'];
}

function getActiveGenerationProfile() {
    const activeProfile = extension_settings.comfyui_gen.active_profile;
    return getGenerationProfile(activeProfile === 'video' ? 'video' : 'image');
}

function getGenerationUiLabels(mediaType) {
    if (mediaType === 'video') {
        return {
            title: t`Video Generation`,
            generating: t`Generating a video...`,
            stopped: t`Video generation stopped.`,
            unavailable: t`Video generation is not available. Check your settings and try again.`,
            promptGenerating: t`Generating video prompt with an LLM...`,
            promptFailed: t`Video prompt generation failed.`,
            failed: t`Video generation failed. Please try again.`,
            discarded: t`Chat changed, generated video discarded.`,
            captionFailed: t`Video prompt captioning failed. Please try again.`,
            promptEmpty: t`Video prompt generation produced no text. Make sure you're using a valid instruct template and try again`,
        };
    }

    return {
        title: t`Image Generation`,
        generating: t`Generating an image...`,
        stopped: t`Image generation stopped.`,
        unavailable: t`Image generation is not available. Check your settings and try again.`,
        promptGenerating: t`Generating image prompt with an LLM...`,
        promptFailed: t`Image prompt generation failed.`,
        failed: t`Image generation failed. Please try again.`,
        discarded: t`Chat changed, generated image discarded.`,
        captionFailed: t`Multimodal captioning failed. Please try again.`,
        promptEmpty: t`Prompt generation produced no text. Make sure you're using a valid instruct template and try again`,
    };
}

function initializeGenerationProfiles() {
    const settings = extension_settings.comfyui_gen;
    if (!settings.generation_profiles || typeof settings.generation_profiles !== 'object' || Array.isArray(settings.generation_profiles)) {
        const videoProfile = createDefaultGenerationProfile(videoPromptTemplates, 'video');
        for (const key of profileSettingKeys) {
            if (settings[key] !== undefined) {
                videoProfile[key] = structuredClone(settings[key]);
            }
        }
        settings.generation_profiles = {
            image: createDefaultGenerationProfile(imagePromptTemplates, 'image'),
            video: videoProfile,
        };
    }

    for (const mediaType of ['image', 'video']) {
        const defaults = defaultGenerationProfiles[mediaType];
        let profile = settings.generation_profiles[mediaType];
        if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
            profile = structuredClone(defaults);
            settings.generation_profiles[mediaType] = profile;
        }
        if (!profile.prompts || typeof profile.prompts !== 'object' || Array.isArray(profile.prompts)) {
            profile.prompts = structuredClone(defaults.prompts);
        }
        if (!Array.isArray(profile.styles)) {
            profile.styles = structuredClone(defaults.styles);
        }
        if (!Array.isArray(profile.comfy_placeholders)) {
            profile.comfy_placeholders = [];
        }
        if (mediaType === 'image') {
            delete profile.duration;
        }
        for (const [key, value] of Object.entries(defaults)) {
            if (profile[key] === undefined) {
                profile[key] = structuredClone(value);
            }
        }
        for (const [key, value] of Object.entries(defaults.prompts)) {
            if (profile.prompts[key] === undefined) {
                profile.prompts[key] = value;
            }
        }
    }

    settings.active_profile = settings.active_profile === 'video' ? 'video' : 'image';
}

const writePromptFieldsDebounced = debounce(writePromptFields, debounce_timeout.relaxed);
const isVideo = (/** @type {string} */ format) => VIDEO_EXTENSIONS.includes(String(format || '').trim().toLowerCase());

/**
 * Generate interceptor for interactive mode triggers.
 * @param {any[]} chat Chat messages
 * @param {number} _ Context size (unused)
 * @param {function(boolean): void} abort Abort generation function
 * @param {string} type Type of the generation
 */
function processTriggers(chat, _, abort, type) {
    if (type === 'quiet') {
        return;
    }

    if (extension_settings.comfyui_gen.function_tool && ToolManager.isToolCallingSupported()) {
        return;
    }

    if (!extension_settings.comfyui_gen.interactive_mode) {
        return;
    }

    const lastMessage = chat[chat.length - 1];

    if (!lastMessage) {
        return;
    }

    const message = lastMessage.mes;
    const isUser = lastMessage.is_user;

    if (!message || !isUser) {
        return;
    }

    const messageLower = message.toLowerCase();

    try {
        const activationRegex = new RegExp(messageTrigger.activationRegex, 'i');
        const activationMatch = messageLower.match(activationRegex);

        if (!activationMatch) {
            return;
        }

        let subject = activationMatch[3].trim();

        if (!subject) {
            return;
        }

        console.log(`SD: Triggered by "${message}", detected subject: "${subject}"`);

        outer: for (const [specialMode, triggers] of Object.entries(messageTrigger.specialCases)) {
            for (const trigger of triggers) {
                if (subject === trigger) {
                    subject = triggerWords[specialMode][0];
                    console.log(`SD: Detected special case "${trigger}", switching to mode ${specialMode}`);
                    break outer;
                }
            }
        }

        abort(true);
        setTimeout(() => generatePicture(initiators.interactive, {}, subject, message), 1);
    } catch {
        console.log('SD: Failed to process triggers.');
    }
}

globalThis.ComfyUI_Gen_ProcessTriggers = processTriggers;

function getSdRequestBody() {
    switch (extension_settings.comfyui_gen.source) {
        case sources.vlad:
            return { url: extension_settings.comfyui_gen.vlad_url, auth: extension_settings.comfyui_gen.vlad_auth };
        case sources.auto:
            return { url: extension_settings.comfyui_gen.auto_url, auth: extension_settings.comfyui_gen.auto_auth };
        case sources.drawthings:
            return { url: extension_settings.comfyui_gen.drawthings_url, auth: extension_settings.comfyui_gen.drawthings_auth };
        default:
            throw new Error('Invalid SD source.');
    }
}

function toggleSourceControls() {
    $('.comfyui_gen_settings [data-comfyui-gen-source]').each(function () {
        const source = $(this).data('comfyui-gen-source').split(',');
        $(this).toggle(source.includes(extension_settings.comfyui_gen.source));
    });
    $('.comfyui_gen_settings [data-comfyui-gen-comfy-type]').each(function () {
        const source = $(this).data('comfyui-gen-comfy-type').split(',');
        $(this).toggle(source.includes(extension_settings.comfyui_gen.comfy_type));
    });
    $('.comfyui_gen_settings [data-comfyui-gen-profile]').each(function () {
        const profiles = $(this).data('comfyui-gen-profile').split(',');
        const sources = String($(this).data('comfyui-gen-source') ?? '').split(',').filter(Boolean);
        const profileVisible = profiles.includes(extension_settings.comfyui_gen.active_profile);
        const sourceVisible = sources.length === 0 || sources.includes(extension_settings.comfyui_gen.source);
        $(this).toggle(profileVisible && sourceVisible);
    });
}

let isLoadingSettings = false;

function saveSettingsUnlessLoading() {
    if (!isLoadingSettings) {
        saveSettingsDebounced();
    }
}

async function loadSettings() {
    // Initialize settings
    if (Object.keys(extension_settings.comfyui_gen).length === 0) {
        Object.assign(extension_settings.comfyui_gen, defaultSettings);
    }

    if (extension_settings.comfyui_gen.unload_chat_model_before_generation === undefined) {
        extension_settings.comfyui_gen.unload_chat_model_before_generation = extension_settings.comfyui_gen.unload_koboldcpp_before_generation ?? false;
    }
    delete extension_settings.comfyui_gen.unload_koboldcpp_before_generation;

    // Insert missing settings
    for (const [key, value] of Object.entries(defaultSettings)) {
        if (extension_settings.comfyui_gen[key] === undefined) {
            extension_settings.comfyui_gen[key] = value;
        }
    }

    if (!extension_settings.comfyui_gen.prompts || typeof extension_settings.comfyui_gen.prompts !== 'object' || Array.isArray(extension_settings.comfyui_gen.prompts)) {
        extension_settings.comfyui_gen.prompts = structuredClone(videoPromptTemplates);
    }

    // Insert missing templates
    for (const [key, value] of Object.entries(videoPromptTemplates)) {
        if (extension_settings.comfyui_gen.prompts[key] === undefined) {
            extension_settings.comfyui_gen.prompts[key] = value;
        }
    }
    initializeGenerationProfiles();

    if (extension_settings.comfyui_gen.character_prompts === undefined) {
        extension_settings.comfyui_gen.character_prompts = {};
    }

    if (extension_settings.comfyui_gen.character_negative_prompts === undefined) {
        extension_settings.comfyui_gen.character_negative_prompts = {};
    }

    if (!Array.isArray(extension_settings.comfyui_gen.styles)) {
        extension_settings.comfyui_gen.styles = defaultStyles;
    }

    // Preserve an original seed if exists
    if (extension_settings.comfyui_gen.original_seed >= 0) {
        extension_settings.comfyui_gen.seed = extension_settings.comfyui_gen.original_seed;
        extension_settings.comfyui_gen.generation_profiles.video.seed = extension_settings.comfyui_gen.original_seed;
        delete extension_settings.comfyui_gen.original_seed;
    }

    $('#comfyui_gen_source').val(extension_settings.comfyui_gen.source);
    $('#comfyui_gen_unload_chat_model_before_generation').prop('checked', extension_settings.comfyui_gen.unload_chat_model_before_generation);
    isLoadingSettings = true;
    try {
        $('#comfyui_gen_hr_scale').val(extension_settings.comfyui_gen.hr_scale).trigger('input');
        $('#comfyui_gen_hr_second_pass_steps').val(extension_settings.comfyui_gen.hr_second_pass_steps).trigger('input');
    } finally {
        isLoadingSettings = false;
    }
    $('#comfyui_gen_novel_anlas_guard').prop('checked', extension_settings.comfyui_gen.novel_anlas_guard);
    $('#comfyui_gen_novel_sm').prop('checked', extension_settings.comfyui_gen.novel_sm);
    $('#comfyui_gen_novel_sm_dyn').prop('checked', extension_settings.comfyui_gen.novel_sm_dyn);
    $('#comfyui_gen_novel_sm_dyn').prop('disabled', !extension_settings.comfyui_gen.novel_sm);
    $('#comfyui_gen_novel_decrisper').prop('checked', extension_settings.comfyui_gen.novel_decrisper);
    $('#comfyui_gen_novel_variety_boost').prop('checked', extension_settings.comfyui_gen.novel_variety_boost);
    $('#comfyui_gen_pollinations_enhance').prop('checked', extension_settings.comfyui_gen.pollinations_enhance);
    $('#comfyui_gen_horde').prop('checked', extension_settings.comfyui_gen.horde);
    $('#comfyui_gen_horde_nsfw').prop('checked', extension_settings.comfyui_gen.horde_nsfw);
    $('#comfyui_gen_horde_karras').prop('checked', extension_settings.comfyui_gen.horde_karras);
    $('#comfyui_gen_horde_sanitize').prop('checked', extension_settings.comfyui_gen.horde_sanitize);
    $('#comfyui_gen_restore_faces').prop('checked', extension_settings.comfyui_gen.restore_faces);
    $('#comfyui_gen_enable_hr').prop('checked', extension_settings.comfyui_gen.enable_hr);
    $('#comfyui_gen_adetailer_face').prop('checked', extension_settings.comfyui_gen.adetailer_face);
    $('#comfyui_gen_auto_url').val(extension_settings.comfyui_gen.auto_url);
    $('#comfyui_gen_auto_auth').val(extension_settings.comfyui_gen.auto_auth);
    $('#comfyui_gen_sdcpp_url').val(extension_settings.comfyui_gen.sdcpp_url);
    $('#comfyui_gen_vlad_url').val(extension_settings.comfyui_gen.vlad_url);
    $('#comfyui_gen_vlad_auth').val(extension_settings.comfyui_gen.vlad_auth);
    $('#comfyui_gen_drawthings_url').val(extension_settings.comfyui_gen.drawthings_url);
    $('#comfyui_gen_drawthings_auth').val(extension_settings.comfyui_gen.drawthings_auth);
    $('#comfyui_gen_interactive_mode').prop('checked', extension_settings.comfyui_gen.interactive_mode);
    $('#comfyui_gen_openai_style').val(extension_settings.comfyui_gen.openai_style);
    $('#comfyui_gen_openai_quality').val(extension_settings.comfyui_gen.openai_quality);
    $('#comfyui_gen_openai_quality_gpt').val(extension_settings.comfyui_gen.openai_quality_gpt);
    $('#comfyui_gen_openai_duration').val(extension_settings.comfyui_gen.openai_duration);
    $('#comfyui_gen_comfy_type').val(extension_settings.comfyui_gen.comfy_type);
    $('#comfyui_gen_comfy_url').val(extension_settings.comfyui_gen.comfy_url);
    $('#comfyui_gen_comfy_prompt').val(extension_settings.comfyui_gen.comfy_prompt);
    $('#comfyui_gen_comfy_runpod_url').val(extension_settings.comfyui_gen.comfy_runpod_url);
    $('#comfyui_gen_wand_visible').prop('checked', extension_settings.comfyui_gen.wand_visible);
    $('#comfyui_gen_command_visible').prop('checked', extension_settings.comfyui_gen.command_visible);
    $('#comfyui_gen_interactive_visible').prop('checked', extension_settings.comfyui_gen.interactive_visible);
    $('#comfyui_gen_tool_visible').prop('checked', extension_settings.comfyui_gen.tool_visible);
    for (const action of quickGenerationActions) {
        $(`#comfyui_gen_${action.settingKey}`).prop('checked', extension_settings.comfyui_gen[action.settingKey]);
    }
    renderQuickGenerationButtons();
    $('#comfyui_gen_stability_style_preset').val(extension_settings.comfyui_gen.stability_style_preset);
    $('#comfyui_gen_huggingface_model_id').val(extension_settings.comfyui_gen.huggingface_model_id);
    $('#comfyui_gen_function_tool').prop('checked', extension_settings.comfyui_gen.function_tool);
    $('#comfyui_gen_bfl_upsampling').prop('checked', extension_settings.comfyui_gen.bfl_upsampling);
    $('#comfyui_gen_google_api').val(extension_settings.comfyui_gen.google_api);
    $('#comfyui_gen_google_enhance').prop('checked', extension_settings.comfyui_gen.google_enhance);
    $('#comfyui_gen_google_duration').val(extension_settings.comfyui_gen.google_duration);

    toggleSourceControls();
    loadGenerationProfileSettings(false);
    addPromptTemplates('image');
    addPromptTemplates('video');
    registerFunctionTool();

    if (settingsReady) {
        scheduleSettingOptionsLoad();
    } else {
        eventSource.once(event_types.SETTINGS_LOADED, scheduleSettingOptionsLoad);
    }
}

function loadGenerationProfileSettings(loadOptions = true) {
    const profile = getActiveGenerationProfile();
    const activeProfile = extension_settings.comfyui_gen.active_profile;
    $('#comfyui_gen_generation_profile').val(activeProfile);

    isLoadingSettings = true;
    try {
        $('#comfyui_gen_scale').val(profile.scale);
        $('#comfyui_gen_scale_value').val(Number(profile.scale).toFixed(1));
        $('#comfyui_gen_steps').val(profile.steps);
        $('#comfyui_gen_steps_value').val(profile.steps);
        toggleSourceControls();
        if (activeProfile === 'video') {
            $('#comfyui_gen_duration').val(profile.duration);
            $('#comfyui_gen_duration_value').val(profile.duration);
        }
        $('#comfyui_gen_prompt_prefix').val(profile.prompt_prefix);
        $('#comfyui_gen_negative_prompt').val(profile.negative_prompt);
        $('#comfyui_gen_width').val(profile.width);
        $('#comfyui_gen_width_value').val(profile.width);
        $('#comfyui_gen_height').val(profile.height);
        $('#comfyui_gen_height_value').val(profile.height);
        $('#comfyui_gen_denoising_strength').val(profile.denoising_strength);
        $('#comfyui_gen_denoising_strength_value').val(Number(profile.denoising_strength).toFixed(2));
        $('#comfyui_gen_clip_skip').val(profile.clip_skip);
        $('#comfyui_gen_clip_skip_value').val(profile.clip_skip);
        $('#comfyui_gen_seed').val(profile.seed);
        $('#comfyui_gen_refine_mode').prop('checked', profile.refine_mode);
        $('#comfyui_gen_multimodal_captioning').prop('checked', profile.multimodal_captioning);
        $('#comfyui_gen_snap').prop('checked', profile.snap);
        $('#comfyui_gen_minimal_prompt_processing').prop('checked', profile.minimal_prompt_processing);
        $('#comfyui_gen_free_extend').prop('checked', profile.free_extend);
        $('#comfyui_gen_sampler').val(profile.sampler);
        $('#comfyui_gen_scheduler').val(profile.scheduler);
        $('#comfyui_gen_model').val(profile.model);
        $('#comfyui_gen_vae').val(profile.vae);
        $('#comfyui_gen_comfy_workflow').val(profile.comfy_workflow);

        const styleSelect = $('#comfyui_gen_style').empty();
        for (const style of profile.styles) {
            const option = document.createElement('option');
            option.value = style.name;
            option.text = style.name;
            option.selected = style.name === profile.style;
            styleSelect.append(option);
        }
        $('#comfyui_gen_resolution').val(getClosestKnownResolution(profile));
    } finally {
        isLoadingSettings = false;
    }

    if (loadOptions) {
        loadSettingOptions().catch(error => {
            console.error('Failed to load settings for the selected generation profile:', error);
        });
    }
}

function onGenerationProfileChange() {
    extension_settings.comfyui_gen.active_profile = $('#comfyui_gen_generation_profile').val() === 'video' ? 'video' : 'image';
    loadGenerationProfileSettings();
    saveSettingsDebounced();
}

/**
 * Find a closest resolution option match for the current width and height.
 */
function getClosestKnownResolution(profile = getActiveGenerationProfile()) {
    let resolutionId = null;
    let minTotalDiff = Infinity;

    const targetAspect = profile.width / profile.height;
    const targetResolution = profile.width * profile.height;

    const diffs = Object.entries(resolutionOptions).map(([id, resolution]) => {
        const aspectDiff = Math.abs((resolution.width / resolution.height) - targetAspect) / targetAspect;
        const resolutionDiff = Math.abs(resolution.width * resolution.height - targetResolution) / targetResolution;
        return { id, totalDiff: aspectDiff + resolutionDiff };
    });

    for (const { id, totalDiff } of diffs) {
        if (totalDiff < minTotalDiff) {
            minTotalDiff = totalDiff;
            resolutionId = id;
        }
    }

    return resolutionId;
}

let settingOptionsLoad = Promise.resolve();

function loadSettingOptions() {
    const nextLoad = settingOptionsLoad.catch(() => undefined).then(() => Promise.all([
        loadSamplers(),
        loadModels(),
        loadSchedulers(),
        loadVaes(),
        loadComfyWorkflows(),
    ]));
    settingOptionsLoad = nextLoad;
    return nextLoad;
}

function scheduleSettingOptionsLoad() {
    loadSettingOptions().catch(error => {
        console.error('Failed to load image generation options:', error);
    });
}

function addPromptTemplates(mediaType) {
    const profile = getGenerationProfile(mediaType);
    const containerId = mediaType === 'video' ? '#comfyui_gen_video_prompt_templates' : '#comfyui_gen_prompt_templates';
    const prefix = mediaType === 'video' ? 'video_' : 'image_';
    $(containerId).empty();

    for (const [name, prompt] of Object.entries(profile.prompts).sort((a, b) => Number(a[0]) - Number(b[0]))) {
        const label = $('<label></label>')
            .text(modeLabels[name])
            .attr('for', `comfyui_gen_${prefix}prompt_${name}`)
            .attr('data-i18n', `sd_prompt_${name}`);
        const textarea = $('<textarea></textarea>')
            .addClass('textarea_compact text_pole')
            .attr('id', `comfyui_gen_${prefix}prompt_${name}`)
            .attr('rows', 3)
            .val(prompt).on('input', () => {
                profile.prompts[name] = textarea.val();
                saveSettingsDebounced();
            });
        const button = $('<button></button>')
            .addClass('menu_button fa-solid fa-undo')
            .attr('title', 'Restore default')
            .attr('data-i18n', 'Restore default')
            .on('click', () => {
                const defaultPrompt = defaultGenerationProfiles[mediaType].prompts[name];
                textarea.val(defaultPrompt);
                profile.prompts[name] = defaultPrompt;
                if (String(name) === String(generationMode.TOOL)) {
                    registerFunctionTool();
                }
                saveSettingsDebounced();
            });
        const container = $('<div></div>')
            .addClass('title_restorable')
            .append(label)
            .append(button);
        $(containerId).append(container);
        $(containerId).append(textarea);
    }
}

function onInteractiveModeInput() {
    extension_settings.comfyui_gen.interactive_mode = !!$(this).prop('checked');
    saveSettingsDebounced();
}

function onMultimodalCaptioningInput() {
    getActiveGenerationProfile().multimodal_captioning = !!$(this).prop('checked');
    saveSettingsDebounced();
}

function onSnapInput() {
    getActiveGenerationProfile().snap = !!$(this).prop('checked');
    saveSettingsDebounced();
}

function onMinimalPromptProcessing() {
    getActiveGenerationProfile().minimal_prompt_processing = !!$(this).prop('checked');
    saveSettingsDebounced();
}

function onUnloadChatModelBeforeGenerationInput() {
    extension_settings.comfyui_gen.unload_chat_model_before_generation = !!$(this).prop('checked');
    saveSettingsDebounced();
}

function onStyleSelect() {
    const profile = getActiveGenerationProfile();
    const selectedStyle = String($('#comfyui_gen_style').find(':selected').val());
    const styleObject = profile.styles.find(x => x.name === selectedStyle);

    if (!styleObject) {
        console.warn(`Could not find style object for ${selectedStyle}`);
        return;
    }

    $('#comfyui_gen_prompt_prefix').val(styleObject.prefix).trigger('input');
    $('#comfyui_gen_negative_prompt').val(styleObject.negative).trigger('input');
    profile.style = selectedStyle;
    saveSettingsDebounced();
}

async function onDeleteStyleClick() {
    const profile = getActiveGenerationProfile();
    const selectedStyle = String($('#comfyui_gen_style').find(':selected').val());
    const styleObject = profile.styles.find(x => x.name === selectedStyle);

    if (!styleObject) {
        return;
    }

    const confirmed = await callGenericPopup(t`Are you sure you want to delete the style "${selectedStyle}"?`, POPUP_TYPE.CONFIRM, '', { okButton: 'Delete', cancelButton: 'Cancel' });

    if (!confirmed) {
        return;
    }

    const index = profile.styles.indexOf(styleObject);

    if (index === -1) {
        return;
    }

    profile.styles.splice(index, 1);
    $('#comfyui_gen_style').find(`option[value="${selectedStyle}"]`).remove();

    if (profile.styles.length > 0) {
        profile.style = profile.styles[0].name;
        $('#comfyui_gen_style').val(profile.style).trigger('change');
    } else {
        profile.style = '';
        $('#comfyui_gen_prompt_prefix').val('').trigger('input');
        $('#comfyui_gen_negative_prompt').val('').trigger('input');
        $('#comfyui_gen_style').val('');
    }

    saveSettingsDebounced();
}

async function onSaveStyleClick() {
    const profile = getActiveGenerationProfile();
    const selectedStyle = profile.style || '';
    const userInput = await callGenericPopup(t`Enter style name:`, POPUP_TYPE.INPUT, selectedStyle);

    if (!userInput) {
        return;
    }

    const name = String(userInput).trim();
    const prefix = String($('#comfyui_gen_prompt_prefix').val());
    const negative = String($('#comfyui_gen_negative_prompt').val());

    const existingStyle = profile.styles.find(x => x.name === name);

    if (existingStyle) {
        existingStyle.prefix = prefix;
        existingStyle.negative = negative;
        $('#comfyui_gen_style').val(name);
        saveSettingsDebounced();
        return;
    }

    const styleObject = {
        name: name,
        prefix: prefix,
        negative: negative,
    };

    profile.styles.push(styleObject);
    const option = document.createElement('option');
    option.value = styleObject.name;
    option.text = styleObject.name;
    option.selected = true;
    $('#comfyui_gen_style').append(option);
    $('#comfyui_gen_style').val(styleObject.name);
    saveSettingsDebounced();
}

async function onRenameStyleClick() {
    const profile = getActiveGenerationProfile();
    const selectedStyle = profile.style;
    const styleObject = profile.styles.find(x => x.name === selectedStyle);

    if (!styleObject) {
        return;
    }

    const newName = await callGenericPopup(t`Enter new style name:`, POPUP_TYPE.INPUT, selectedStyle);

    if (!newName) {
        return;
    }

    const name = String(newName).trim();

    if (name === selectedStyle) {
        return;
    }

    const existingStyle = profile.styles.find(x => x.name === name);

    if (existingStyle) {
        toastr.error(t`A style with that name already exists`);
        return;
    }

    styleObject.name = name;
    profile.style = name;

    $('#comfyui_gen_style').empty();
    for (const style of profile.styles) {
        const option = document.createElement('option');
        option.value = style.name;
        option.text = style.name;
        option.selected = style.name === profile.style;
        $('#comfyui_gen_style').append(option);
    }

    saveSettingsDebounced();
}

/**
 * Modifies prompt based on user inputs.
 * @param {string} prompt Prompt to refine
 * @param {object} [args] Additional arguments for refinement
 * @param {string} [args.negative] Negative prompt to prefill
 * @param {string} [args.resolution] Saved resolution to offer as a checkbox option
 * @returns {Promise<string>} Refined prompt
 */
async function refinePrompt(prompt, args = null, profile = getActiveGenerationProfile(), mediaType = 'image') {
    if (profile.refine_mode) {
        /** @type {import('../../../popup.js').CustomPopupInput[]} */
        const customInputs = [];

        if (args?.negative) {
            customInputs.push({
                id: 'comfyui_gen_refine_negative',
                label: t`Negative prompt (optional)`,
                type: 'textarea',
                rows: 4,
                defaultState: String(args.negative || ''),
            });
        }

        if (args?.resolution) {
            customInputs.push({
                id: 'comfyui_gen_use_saved_resolution',
                label: t`Use saved resolution (${args.resolution})`,
                type: 'checkbox',
                defaultState: true,
            });
        }

        const title = mediaType === 'video' ? t`Review and edit the video prompt:` : t`Review and edit the prompt:`;
        const message = mediaType === 'video'
            ? t`Press "Cancel" to abort the video generation.`
            : t`Press "Cancel" to abort the image generation.`;
        const refinedPrompt = await Popup.show.input(
            title,
            message,
            prompt.trim(),
            {
                rows: 8,
                okButton: t`Continue`,
                cancelButton: t`Cancel`,
                customInputs,
                onClose: (popup) => {
                    if (!popup.result || !(popup.inputResults instanceof Map) || !args) {
                        return;
                    }

                    const negativeInput = popup.inputResults.get('comfyui_gen_refine_negative');
                    const useSavedResolution = popup.inputResults.get('comfyui_gen_use_saved_resolution');

                    if (negativeInput) {
                        args.negative = negativeInput.toString().trim();
                    }
                    if (!useSavedResolution) {
                        args.resolution = null;
                    }
                },
            });

        if (refinedPrompt) {
            return String(refinedPrompt);
        } else {
            throw new Error('Generation aborted by user.');
        }
    }

    return prompt;
}

async function onChatChanged() {
    if (this_chid === undefined || selected_group) {
        $('#comfyui_gen_character_prompt_block').hide();
        return;
    }

    $('#comfyui_gen_character_prompt_block').show();

    const key = getCharaFilename(this_chid);
    let characterPrompt = key ? (extension_settings.comfyui_gen.character_prompts[key] || '') : '';
    let negativePrompt = key ? (extension_settings.comfyui_gen.character_negative_prompts[key] || '') : '';

    const context = getContext();
    const sharedPromptData = context?.characters[this_chid]?.data?.extensions?.comfyui_gen_character_prompt;
    const hasSharedData = sharedPromptData && typeof sharedPromptData === 'object';

    if (typeof sharedPromptData?.positive === 'string' && !characterPrompt && sharedPromptData.positive) {
        characterPrompt = sharedPromptData.positive;
        extension_settings.comfyui_gen.character_prompts[key] = characterPrompt;
    }
    if (typeof sharedPromptData?.negative === 'string' && !negativePrompt && sharedPromptData.negative) {
        negativePrompt = sharedPromptData.negative;
        extension_settings.comfyui_gen.character_negative_prompts[key] = negativePrompt;
    }

    $('#comfyui_gen_character_prompt').val(characterPrompt);
    $('#comfyui_gen_character_negative_prompt').val(negativePrompt);
    $('#comfyui_gen_character_prompt_share').prop('checked', hasSharedData);
    await adjustElementScrollHeight();
}

async function adjustElementScrollHeight() {
    if (CSS.supports('field-sizing', 'content') || !$('.comfyui_gen_settings').is(':visible')) {
        return;
    }

    await resetScrollHeight($('#comfyui_gen_prompt_prefix'));
    await resetScrollHeight($('#comfyui_gen_negative_prompt'));
    await resetScrollHeight($('#comfyui_gen_character_prompt'));
    await resetScrollHeight($('#comfyui_gen_character_negative_prompt'));
}

async function onCharacterPromptInput() {
    const key = getCharaFilename(this_chid);
    extension_settings.comfyui_gen.character_prompts[key] = $('#comfyui_gen_character_prompt').val();
    saveSettingsDebounced();
    writePromptFieldsDebounced(this_chid);
    if (CSS.supports('field-sizing', 'content')) return;
    await resetScrollHeight($(this));
}

async function onCharacterNegativePromptInput() {
    const key = getCharaFilename(this_chid);
    extension_settings.comfyui_gen.character_negative_prompts[key] = $('#comfyui_gen_character_negative_prompt').val();
    saveSettingsDebounced();
    writePromptFieldsDebounced(this_chid);
    if (CSS.supports('field-sizing', 'content')) return;
    await resetScrollHeight($(this));
}

function getCharacterPrefix() {
    if (this_chid === undefined || selected_group) {
        return '';
    }

    const key = getCharaFilename(this_chid);

    if (key) {
        return extension_settings.comfyui_gen.character_prompts[key] || '';
    }

    return '';
}

function getCharacterNegativePrefix() {
    if (this_chid === undefined || selected_group) {
        return '';
    }

    const key = getCharaFilename(this_chid);

    if (key) {
        return extension_settings.comfyui_gen.character_negative_prompts[key] || '';
    }

    return '';
}

/**
 * Combines two prompt prefixes into one.
 * @param {string} str1 Base string
 * @param {string} str2 Secondary string
 * @param {string} macro Macro to replace with the secondary string
 * @returns {string} Combined string with a comma between them
 */
function combinePrefixes(str1, str2, macro = '') {
    // Remove leading/trailing white spaces and commas from the strings
    const process = (s) => s.trim().replace(/^,|,$/g, '').trim();

    if (!str2) {
        return str1;
    }

    str1 = process(str1);
    str2 = process(str2);

    // Combine the strings with a comma between them)
    const result = macro && str1.includes(macro) ? str1.replace(macro, str2) : `${str1}, ${str2},`;
    return process(result);
}

function onRefineModeInput() {
    getActiveGenerationProfile().refine_mode = !!$('#comfyui_gen_refine_mode').prop('checked');
    saveSettingsDebounced();
}

function onFreeExtendInput() {
    getActiveGenerationProfile().free_extend = !!$('#comfyui_gen_free_extend').prop('checked');
    saveSettingsDebounced();
}

function onWandVisibleInput() {
    extension_settings.comfyui_gen.wand_visible = !!$('#comfyui_gen_wand_visible').prop('checked');
    saveSettingsDebounced();
}

function onCommandVisibleInput() {
    extension_settings.comfyui_gen.command_visible = !!$('#comfyui_gen_command_visible').prop('checked');
    saveSettingsDebounced();
}

function onInteractiveVisibleInput() {
    extension_settings.comfyui_gen.interactive_visible = !!$('#comfyui_gen_interactive_visible').prop('checked');
    saveSettingsDebounced();
}

function onToolVisibleInput() {
    extension_settings.comfyui_gen.tool_visible = !!$('#comfyui_gen_tool_visible').prop('checked');
    saveSettingsDebounced();
}

function onQuickGenerationButtonVisibilityInput() {
    const settingKey = this.dataset.setting;
    extension_settings.comfyui_gen[settingKey] = !!this.checked;
    saveSettingsDebounced();
    renderQuickGenerationButtons();
}

function onClipSkipInput() {
    const profile = getActiveGenerationProfile();
    profile.clip_skip = Number($('#comfyui_gen_clip_skip').val());
    $('#comfyui_gen_clip_skip_value').val(profile.clip_skip);
    saveSettingsDebounced();
}

function onSeedInput() {
    getActiveGenerationProfile().seed = Number($('#comfyui_gen_seed').val());
    saveSettingsDebounced();
}

function onScaleInput() {
    const profile = getActiveGenerationProfile();
    profile.scale = Number($('#comfyui_gen_scale').val());
    $('#comfyui_gen_scale_value').val(profile.scale.toFixed(1));
    saveSettingsUnlessLoading();
}

function onStepsInput() {
    const profile = getActiveGenerationProfile();
    profile.steps = Number($('#comfyui_gen_steps').val());
    $('#comfyui_gen_steps_value').val(profile.steps);
    saveSettingsUnlessLoading();
}

function onDurationInput() {
    if (extension_settings.comfyui_gen.active_profile !== 'video') {
        return;
    }
    const profile = getActiveGenerationProfile();
    profile.duration = Number($('#comfyui_gen_duration').val());
    $('#comfyui_gen_duration_value').val(profile.duration);
    saveSettingsUnlessLoading();
}

async function onPromptPrefixInput() {
    getActiveGenerationProfile().prompt_prefix = $('#comfyui_gen_prompt_prefix').val();
    saveSettingsUnlessLoading();
    if (CSS.supports('field-sizing', 'content')) return;
    await resetScrollHeight($(this));
}

async function onNegativePromptInput() {
    getActiveGenerationProfile().negative_prompt = $('#comfyui_gen_negative_prompt').val();
    saveSettingsUnlessLoading();
    if (CSS.supports('field-sizing', 'content')) return;
    await resetScrollHeight($(this));
}

function onSamplerChange() {
    getActiveGenerationProfile().sampler = $('#comfyui_gen_sampler').find(':selected').val();
    saveSettingsDebounced();
}

function onADetailerFaceChange() {
    extension_settings.comfyui_gen.adetailer_face = !!$('#comfyui_gen_adetailer_face').prop('checked');
    saveSettingsDebounced();
}

const resolutionOptions = {
    sd_res_320x320: { width: 320, height: 320, name: translate('320x320 (1:1, icons, 0.1MP)', 'sd_res_320x320') },
    sd_res_384x288: { width: 384, height: 288, name: translate('384x288 (4:3, icons, 0.1MP)', 'sd_res_384x288') },
    sd_res_288x384: { width: 288, height: 384, name: translate('288x384 (3:4, icons, 0.1MP)', 'sd_res_288x384') },
    sd_res_416x256: { width: 416, height: 256, name: translate('416x256 (16:9, icons, 0.1MP)', 'sd_res_416x256') },
    sd_res_256x416: { width: 256, height: 416, name: translate('256x416 (9:16, icons, 0.1MP)', 'sd_res_256x416') },
    sd_res_448x448: { width: 448, height: 448, name: translate('448x448 (1:1, icons, 0.2MP)', 'sd_res_448x448') },
    sd_res_544x384: { width: 544, height: 384, name: translate('544x384 (4:3, icons, 0.2MP)', 'sd_res_544x384') },
    sd_res_384x544: { width: 384, height: 544, name: translate('384x544 (3:4, icons, 0.2MP)', 'sd_res_384x544') },
    sd_res_608x352: { width: 608, height: 352, name: translate('608x352 (16:9, icons, 0.2MP)', 'sd_res_608x352') },
    sd_res_352x608: { width: 352, height: 608, name: translate('352x608 (9:16, icons, 0.2MP)', 'sd_res_352x608') },
    sd_res_512x512: { width: 512, height: 512, name: translate('512x512 (1:1, icons, profile pictures)', 'sd_res_512x512') },
    sd_res_600x600: { width: 608, height: 608, name: '608x608 (1:1, icons, profile pictures)' },
    sd_res_512x768: { width: 512, height: 768, name: translate('512x768 (2:3, vertical character card)', 'sd_res_512x768') },
    sd_res_768x512: { width: 768, height: 512, name: translate('768x512 (3:2, horizontal 35-mm movie film)', 'sd_res_768x512') },
    sd_res_960x540: { width: 960, height: 544, name: '960x544 (approx. 16:9, horizontal wallpaper)' },
    sd_res_540x960: { width: 544, height: 960, name: '544x960 (approx. 9:16, vertical wallpaper)' },
    sd_res_1920x1088: { width: 1920, height: 1088, name: 'FHD 1920x1088 (approx. 16:9, landscape)' },
    sd_res_1088x1920: { width: 1088, height: 1920, name: 'FHD 1088x1920 (approx. 9:16, portrait)' },
    sd_res_1024x1024: { width: 1024, height: 1024, name: '1024x1024 (1:1, SDXL)' },
    sd_res_1152x896: { width: 1152, height: 896, name: '1152x896 (9:7, SDXL)' },
    sd_res_896x1152: { width: 896, height: 1152, name: '896x1152 (7:9, SDXL)' },
    sd_res_1216x832: { width: 1216, height: 832, name: '1216x832 (19:13, SDXL)' },
    sd_res_832x1216: { width: 832, height: 1216, name: '832x1216 (13:19, SDXL)' },
    sd_res_1344x768: { width: 1344, height: 768, name: '1344x768 (4:3, SDXL)' },
    sd_res_768x1344: { width: 768, height: 1344, name: '768x1344 (3:4, SDXL)' },
    sd_res_1536x640: { width: 1536, height: 640, name: '1536x640 (24:10, SDXL)' },
    sd_res_640x1536: { width: 640, height: 1536, name: '640x1536 (10:24, SDXL)' },
    sd_res_1536x1024: { width: 1536, height: 1024, name: '1536x1024 (3:2, ChatGPT)' },
    sd_res_1024x1536: { width: 1024, height: 1536, name: '1024x1536 (2:3, ChatGPT)' },
    sd_res_1024x1792: { width: 1024, height: 1792, name: '1024x1792 (4:7, DALL-E)' },
    sd_res_1792x1024: { width: 1792, height: 1024, name: '1792x1024 (7:4, DALL-E)' },
    sd_res_1280x1280: { width: 1280, height: 1280, name: '1280x1280 (1:1, Z.AI)' },
    sd_res_1568x1056: { width: 1568, height: 1056, name: '1568x1056 (3:2, Z.AI)' },
    sd_res_1056x1568: { width: 1056, height: 1568, name: '1056x1568 (2:3, Z.AI)' },
    sd_res_1472x1088: { width: 1472, height: 1088, name: '1472x1088 (4:3, Z.AI)' },
    sd_res_1088x1472: { width: 1088, height: 1472, name: '1088x1472 (3:4, Z.AI)' },
    sd_res_1728x960: { width: 1728, height: 960, name: '1728x960 (16:9, Z.AI)' },
    sd_res_960x1728: { width: 960, height: 1728, name: '960x1728 (9:16, Z.AI)' },
    sd_res_1280x720: { width: 1280, height: 736, name: 'HD 1280x736 (approx. 16:9, landscape)' },
    sd_res_720x1280: { width: 736, height: 1280, name: 'HD 736x1280 (approx. 9:16, portrait)' },
    sd_res_hd_square: { width: 736, height: 736, name: 'HD 736x736 (1:1)' },
    sd_res_fhd_square: { width: 1088, height: 1088, name: 'FHD 1088x1088 (1:1)' },
    sd_res_qhd_landscape: { width: 2560, height: 1440, name: 'QHD 2560x1440 (16:9, landscape)' },
    sd_res_qhd_portrait: { width: 1440, height: 2560, name: 'QHD 1440x2560 (9:16, portrait)' },
    sd_res_qhd_square: { width: 1440, height: 1440, name: 'QHD 1440x1440 (1:1)' },
    sd_res_uhd_landscape: { width: 3840, height: 2176, name: 'UHD 3840x2176 (approx. 16:9, landscape)' },
    sd_res_uhd_portrait: { width: 2176, height: 3840, name: 'UHD 2176x3840 (approx. 9:16, portrait)' },
    sd_res_uhd_square: { width: 2176, height: 2176, name: 'UHD 2176x2176 (1:1)' },
    
};

function onResolutionChange() {
    const selectedOption = $('#comfyui_gen_resolution').val();
    const selectedResolution = resolutionOptions[selectedOption];

    if (!selectedResolution) {
        console.warn(`Could not find resolution option for ${selectedOption}`);
        return;
    }

    $('#comfyui_gen_height').val(selectedResolution.height).trigger('input');
    $('#comfyui_gen_width').val(selectedResolution.width).trigger('input');
}

function onSchedulerChange() {
    getActiveGenerationProfile().scheduler = $('#comfyui_gen_scheduler').find(':selected').val();
    saveSettingsDebounced();
}

function onWidthInput() {
    const profile = getActiveGenerationProfile();
    profile.width = Number($('#comfyui_gen_width').val());
    $('#comfyui_gen_width_value').val(profile.width);
    saveSettingsUnlessLoading();
}

function onHeightInput() {
    const profile = getActiveGenerationProfile();
    profile.height = Number($('#comfyui_gen_height').val());
    $('#comfyui_gen_height_value').val(profile.height);
    saveSettingsUnlessLoading();
}

function onSwapDimensionsClick() {
    const profile = getActiveGenerationProfile();
    const w = profile.height;
    const h = profile.width;
    $('#comfyui_gen_width').val(w).trigger('input');
    $('#comfyui_gen_height').val(h).trigger('input');
    saveSettingsDebounced();
}

async function onSourceChange() {
    extension_settings.comfyui_gen.source = $('#comfyui_gen_source').find(':selected').val();
    const profile = getActiveGenerationProfile();
    profile.model = null;
    profile.sampler = null;
    profile.scheduler = null;
    profile.vae = null;
    toggleSourceControls();
    saveSettingsDebounced();
    await loadSettingOptions();
}

async function onComfyTypeChange() {
    extension_settings.comfyui_gen.comfy_type = $('#comfyui_gen_comfy_type').find(':selected').val();
    await onSourceChange();
}

function onFunctionToolInput() {
    extension_settings.comfyui_gen.function_tool = !!$(this).prop('checked');
    saveSettingsDebounced();
    registerFunctionTool();
}

async function onOpenAiStyleSelect() {
    extension_settings.comfyui_gen.openai_style = String($('#comfyui_gen_openai_style').find(':selected').val());
    saveSettingsDebounced();
}

async function onOpenAiQualitySelect() {
    extension_settings.comfyui_gen.openai_quality = String($('#comfyui_gen_openai_quality').find(':selected').val());
    saveSettingsDebounced();
}

async function onOpenAiDurationSelect() {
    extension_settings.comfyui_gen.openai_duration = String($('#comfyui_gen_openai_duration').find(':selected').val());
    saveSettingsDebounced();
}

async function onViewAnlasClick() {
    const result = await loadNovelSubscriptionData();

    if (!result) {
        toastr.warning('Are you subscribed?', 'Could not load NovelAI subscription data');
        return;
    }

    const anlas = getNovelAnlas();
    const unlimitedGeneration = getNovelUnlimitedImageGeneration();

    toastr.info(`Free image generation: ${unlimitedGeneration ? 'Yes' : 'No'}`, `Anlas: ${anlas}`);
}

function onNovelAnlasGuardInput() {
    extension_settings.comfyui_gen.novel_anlas_guard = !!$('#comfyui_gen_novel_anlas_guard').prop('checked');
    saveSettingsDebounced();
}

function onNovelSmInput() {
    extension_settings.comfyui_gen.novel_sm = !!$('#comfyui_gen_novel_sm').prop('checked');
    saveSettingsDebounced();

    if (!extension_settings.comfyui_gen.novel_sm) {
        $('#comfyui_gen_novel_sm_dyn').prop('checked', false).prop('disabled', true).trigger('input');
    } else {
        $('#comfyui_gen_novel_sm_dyn').prop('disabled', false);
    }
}

function onNovelSmDynInput() {
    extension_settings.comfyui_gen.novel_sm_dyn = !!$('#comfyui_gen_novel_sm_dyn').prop('checked');
    saveSettingsDebounced();
}

function onNovelDecrisperInput() {
    extension_settings.comfyui_gen.novel_decrisper = !!$('#comfyui_gen_novel_decrisper').prop('checked');
    saveSettingsDebounced();
}

function onNovelVarietyBoostInput() {
    extension_settings.comfyui_gen.novel_variety_boost = !!$('#comfyui_gen_novel_variety_boost').prop('checked');
    saveSettingsDebounced();
}

function onPollinationsEnhanceInput() {
    extension_settings.comfyui_gen.pollinations_enhance = !!$('#comfyui_gen_pollinations_enhance').prop('checked');
    saveSettingsDebounced();
}

function onHordeNsfwInput() {
    extension_settings.comfyui_gen.horde_nsfw = !!$(this).prop('checked');
    saveSettingsDebounced();
}

function onHordeKarrasInput() {
    extension_settings.comfyui_gen.horde_karras = !!$(this).prop('checked');
    saveSettingsDebounced();
}

function onHordeSanitizeInput() {
    extension_settings.comfyui_gen.horde_sanitize = !!$(this).prop('checked');
    saveSettingsDebounced();
}

function onRestoreFacesInput() {
    extension_settings.comfyui_gen.restore_faces = !!$(this).prop('checked');
    saveSettingsDebounced();
}

function onHighResFixInput() {
    extension_settings.comfyui_gen.enable_hr = !!$(this).prop('checked');
    saveSettingsDebounced();
}

function onAutoUrlInput() {
    extension_settings.comfyui_gen.auto_url = $('#comfyui_gen_auto_url').val();
    saveSettingsDebounced();
}

function onAutoAuthInput() {
    extension_settings.comfyui_gen.auto_auth = $('#comfyui_gen_auto_auth').val();
    saveSettingsDebounced();
}

function onSdcppUrlInput() {
    extension_settings.comfyui_gen.sdcpp_url = $('#comfyui_gen_sdcpp_url').val();
    saveSettingsDebounced();
}

function onVladUrlInput() {
    extension_settings.comfyui_gen.vlad_url = $('#comfyui_gen_vlad_url').val();
    saveSettingsDebounced();
}

function onVladAuthInput() {
    extension_settings.comfyui_gen.vlad_auth = $('#comfyui_gen_vlad_auth').val();
    saveSettingsDebounced();
}

function onDrawthingsUrlInput() {
    extension_settings.comfyui_gen.drawthings_url = $('#comfyui_gen_drawthings_url').val();
    saveSettingsDebounced();
}

function onDrawthingsAuthInput() {
    extension_settings.comfyui_gen.drawthings_auth = $('#comfyui_gen_drawthings_auth').val();
    saveSettingsDebounced();
}

function onHrUpscalerChange() {
    extension_settings.comfyui_gen.hr_upscaler = $('#comfyui_gen_hr_upscaler').find(':selected').val();
    saveSettingsDebounced();
}

function onHrScaleInput() {
    extension_settings.comfyui_gen.hr_scale = Number($('#comfyui_gen_hr_scale').val());
    $('#comfyui_gen_hr_scale_value').val(extension_settings.comfyui_gen.hr_scale.toFixed(1));
    saveSettingsUnlessLoading();
}

function onDenoisingStrengthInput() {
    const profile = getActiveGenerationProfile();
    profile.denoising_strength = Number($('#comfyui_gen_denoising_strength').val());
    $('#comfyui_gen_denoising_strength_value').val(profile.denoising_strength.toFixed(2));
    saveSettingsUnlessLoading();
}

function onHrSecondPassStepsInput() {
    extension_settings.comfyui_gen.hr_second_pass_steps = Number($('#comfyui_gen_hr_second_pass_steps').val());
    $('#comfyui_gen_hr_second_pass_steps_value').val(extension_settings.comfyui_gen.hr_second_pass_steps);
    saveSettingsUnlessLoading();
}

function onComfyUrlInput() {
    extension_settings.comfyui_gen.comfy_url = String($('#comfyui_gen_comfy_url').val());
    saveSettingsDebounced();
}

function onComfyRunPodUrlInput() {
    extension_settings.comfyui_gen.comfy_runpod_url = String($('#comfyui_gen_comfy_runpod_url').val());
    saveSettingsDebounced();
}

function onHFModelInput() {
    extension_settings.comfyui_gen.huggingface_model_id = $('#comfyui_gen_huggingface_model_id').val();
    saveSettingsDebounced();
}

function onComfyWorkflowChange() {
    getActiveGenerationProfile().comfy_workflow = $('#comfyui_gen_comfy_workflow').find(':selected').val();
    saveSettingsDebounced();
}

function onBflUpsamplingInput() {
    extension_settings.comfyui_gen.bfl_upsampling = !!$('#comfyui_gen_bfl_upsampling').prop('checked');
    saveSettingsDebounced();
}

function onStabilityStylePresetChange() {
    extension_settings.comfyui_gen.stability_style_preset = String($('#comfyui_gen_stability_style_preset').val());
    saveSettingsDebounced();
}

async function changeComfyWorkflow(_, name) {
    name = name.replace(/(\.json)?$/i, '.json');
    if ($(`#comfyui_gen_comfy_workflow > [value="${name}"]`).length > 0) {
        getActiveGenerationProfile().comfy_workflow = name;
        $('#comfyui_gen_comfy_workflow').val(name);
        saveSettingsDebounced();
    } else {
        toastr.error(`ComfyUI Workflow "${name}" does not exist.`);
    }
    return '';
}

async function validateAutoUrl() {
    try {
        if (!extension_settings.comfyui_gen.auto_url) {
            throw new Error('URL is not set.');
        }

        const result = await fetch('/api/sd/ping', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify(getSdRequestBody()),
        });

        if (!result.ok) {
            throw new Error('SD WebUI returned an error.');
        }

        await loadSettingOptions();
        toastr.success('SD WebUI API connected.');
    } catch (error) {
        toastr.error(`Could not validate SD WebUI API: ${error.message}`);
    }
}

async function validateSdcppUrl() {
    try {
        if (!extension_settings.comfyui_gen.sdcpp_url) {
            throw new Error('URL is not set.');
        }

        const result = await fetch('/api/sd/sdcpp/ping', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify({ url: extension_settings.comfyui_gen.sdcpp_url }),
        });

        if (!result.ok) {
            throw new Error('stable-diffusion.cpp server returned an error.');
        }

        await loadSettingOptions();
        toastr.success('stable-diffusion.cpp server connected.');
    } catch (error) {
        toastr.error(`Could not validate stable-diffusion.cpp server: ${error.message}`);
    }
}

async function validateDrawthingsUrl() {
    try {
        if (!extension_settings.comfyui_gen.drawthings_url) {
            throw new Error('URL is not set.');
        }

        const result = await fetch('/api/sd/drawthings/ping', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify(getSdRequestBody()),
        });

        if (!result.ok) {
            throw new Error('SD Drawthings returned an error.');
        }

        await loadSettingOptions();
        toastr.success('SD Drawthings API connected.');
    } catch (error) {
        toastr.error(`Could not validate SD Drawthings API: ${error.message}`);
    }
}

async function validateVladUrl() {
    try {
        if (!extension_settings.comfyui_gen.vlad_url) {
            throw new Error('URL is not set.');
        }

        const result = await fetch('/api/sd/ping', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify(getSdRequestBody()),
        });

        if (!result.ok) {
            throw new Error('SD.Next returned an error.');
        }

        await loadSettingOptions();
        toastr.success('SD.Next API connected.');
    } catch (error) {
        toastr.error(`Could not validate SD.Next API: ${error.message}`);
    }
}

async function validateComfyUrl() {
    try {
        if (!extension_settings.comfyui_gen.comfy_url) {
            throw new Error('URL is not set.');
        }

        const result = await fetch('/api/sd/comfy/ping', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify({
                url: extension_settings.comfyui_gen.comfy_url,
            }),
        });
        if (!result.ok) {
            throw new Error('ComfyUI returned an error.');
        }

        await loadSettingOptions();
        toastr.success('ComfyUI API connected.');
    } catch (error) {
        toastr.error(`Could not validate ComfyUI API: ${error.message}`);
    }
}

async function validateComfyRunPodUrl() {
    try {
        if (!extension_settings.comfyui_gen.comfy_runpod_url) {
            throw new Error('URL is not set.');
        }

        const result = await fetch('/api/sd/comfyrunpod/ping', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify({
                url: extension_settings.comfyui_gen.comfy_runpod_url,
            }),
        });
        if (!result.ok) {
            throw new Error('ComfyUI RunPod returned an error.');
        }

        await loadSettingOptions();
        toastr.success('ComfyUI RunPod API connected.');
    } catch (error) {
        toastr.error(`Could not validate ComfyUI RunPod API: ${error.message}`);
    }
}

async function onModelChange() {
    const profile = getActiveGenerationProfile();
    const selectedModel = $('#comfyui_gen_model').find(':selected');
    profile.model = selectedModel.val();
    saveSettingsDebounced();

    if (profile.model && extension_settings.comfyui_gen.source === sources.electronhub) {
        const cachedModel = selectedModel.data('model');
        const models = cachedModel ? [cachedModel] : await loadElectronHubModels();
        ensureElectronHubQualitySelect(models);
    }

    switchModelSpecificControls(profile.model);

    const updateRemoteModelSources = [
        sources.auto,
        sources.vlad,
        sources.extras,
    ];

    if (!updateRemoteModelSources.includes(extension_settings.comfyui_gen.source)) {
        return;
    }

    toastr.info('Updating remote model...', 'Please wait');
    if (extension_settings.comfyui_gen.source === sources.extras) {
        await updateExtrasRemoteModel();
    }
    if (extension_settings.comfyui_gen.source === sources.auto || extension_settings.comfyui_gen.source === sources.vlad) {
        await updateAutoRemoteModel();
    }
    toastr.success('Model successfully loaded!', 'Image Generation');
}

async function getAutoRemoteModel() {
    try {
        const result = await fetch('/api/sd/get-model', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify(getSdRequestBody()),
        });

        if (!result.ok) {
            throw new Error('SD WebUI returned an error.');
        }

        return await result.text();
    } catch (error) {
        console.error(error);
        return null;
    }
}

async function getDrawthingsRemoteModel() {
    try {
        const result = await fetch('/api/sd/drawthings/get-model', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify(getSdRequestBody()),
        });

        if (!result.ok) {
            throw new Error('SD DrawThings API returned an error.');
        }

        return await result.text();
    } catch (error) {
        console.error(error);
        return null;
    }
}

async function onVaeChange() {
    getActiveGenerationProfile().vae = $('#comfyui_gen_vae').find(':selected').val();
}

async function getAutoRemoteUpscalers() {
    try {
        const result = await fetch('/api/sd/upscalers', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify(getSdRequestBody()),
        });

        if (!result.ok) {
            throw new Error('SD WebUI returned an error.');
        }

        return await result.json();
    } catch (error) {
        console.error(error);
        return [extension_settings.comfyui_gen.hr_upscaler];
    }
}

async function getAutoRemoteSchedulers() {
    try {
        const result = await fetch('/api/sd/schedulers', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify(getSdRequestBody()),
        });

        if (!result.ok) {
            throw new Error('SD WebUI returned an error.');
        }

        return await result.json();
    } catch (error) {
        console.error(error);
        return ['N/A'];
    }
}

async function getVladRemoteUpscalers() {
    try {
        const result = await fetch('/api/sd/sd-next/upscalers', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify(getSdRequestBody()),
        });

        if (!result.ok) {
            throw new Error('SD.Next returned an error.');
        }

        return await result.json();
    } catch (error) {
        console.error(error);
        return [extension_settings.comfyui_gen.hr_upscaler];
    }
}

async function getDrawthingsRemoteUpscalers() {
    try {
        const result = await fetch('/api/sd/drawthings/get-upscaler', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify(getSdRequestBody()),
        });

        if (!result.ok) {
            throw new Error('SD DrawThings API returned an error.');
        }

        const data = await result.text();

        return data ? [data] : ['N/A'];
    } catch (error) {
        console.error(error);
        return ['N/A'];
    }
}

async function updateAutoRemoteModel() {
    try {
        const result = await fetch('/api/sd/set-model', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify({ ...getSdRequestBody(), model: extension_settings.comfyui_gen.model }),
        });

        if (!result.ok) {
            throw new Error('SD WebUI returned an error.');
        }

        console.log('Model successfully updated on SD WebUI remote.');
    } catch (error) {
        console.error(error);
        toastr.error(`Could not update SD WebUI model: ${error.message}`);
    }
}

async function updateExtrasRemoteModel() {
    const url = new URL(getApiUrl());
    url.pathname = '/api/image/model';
    const getCurrentModelResult = await doExtrasFetch(url, {
        method: 'POST',
        body: JSON.stringify({ model: extension_settings.comfyui_gen.model }),
    });

    if (getCurrentModelResult.ok) {
        console.log('Model successfully updated on SD remote.');
    }
}

async function loadSamplers() {
    const profile = getActiveGenerationProfile();
    $('#comfyui_gen_sampler').empty();
    let samplers = [];

    switch (extension_settings.comfyui_gen.source) {
        case sources.extras:
            samplers = await loadExtrasSamplers();
            break;
        case sources.horde:
            samplers = await loadHordeSamplers();
            break;
        case sources.auto:
            samplers = await loadAutoSamplers();
            break;
        case sources.sdcpp:
            samplers = await loadSdcppSamplers();
            break;
        case sources.drawthings:
            samplers = await loadDrawthingsSamplers();
            break;
        case sources.novel:
            samplers = await loadNovelSamplers();
            break;
        case sources.vlad:
            samplers = await loadVladSamplers();
            break;
        case sources.openai:
            samplers = ['N/A'];
            break;
        case sources.aimlapi:
            samplers = ['N/A'];
            break;
        case sources.comfy:
            samplers = await loadComfySamplers();
            break;
        case sources.togetherai:
            samplers = ['N/A'];
            break;
        case sources.pollinations:
            samplers = ['N/A'];
            break;
        case sources.stability:
            samplers = ['N/A'];
            break;
        case sources.huggingface:
            samplers = ['N/A'];
            break;
        case sources.chutes:
            samplers = ['N/A'];
            break;
        case sources.electronhub:
            samplers = ['N/A'];
            break;
        case sources.nanogpt:
            samplers = ['N/A'];
            break;
        case sources.bfl:
            samplers = ['N/A'];
            break;
        case sources.falai:
            samplers = ['N/A'];
            break;
        case sources.xai:
            samplers = ['N/A'];
            break;
        case sources.google:
            samplers = ['N/A'];
            break;
        case sources.zai:
            samplers = ['N/A'];
            break;
        case sources.openrouter:
            samplers = ['N/A'];
            break;
        case sources.workersai:
            samplers = ['N/A'];
            break;
    }

    for (const sampler of samplers) {
        const option = document.createElement('option');
        option.innerText = sampler;
        option.value = sampler;
        option.selected = sampler === profile.sampler;
        $('#comfyui_gen_sampler').append(option);
    }

    if (!profile.sampler && samplers.length > 0) {
        profile.sampler = samplers[0];
        $('#comfyui_gen_sampler').val(profile.sampler).trigger('change');
    }
}

async function loadHordeSamplers() {
    const result = await fetch('/api/horde/sd-samplers', {
        method: 'POST',
        headers: getRequestHeaders({ omitContentType: true }),
    });

    if (result.ok) {
        return await result.json();
    }

    return [];
}

async function loadExtrasSamplers() {
    if (!modules.includes('sd')) {
        return [];
    }

    const url = new URL(getApiUrl());
    url.pathname = '/api/image/samplers';
    const result = await doExtrasFetch(url);

    if (result.ok) {
        const data = await result.json();
        return data.samplers;
    }

    return [];
}

async function loadAutoSamplers() {
    if (!extension_settings.comfyui_gen.auto_url) {
        return [];
    }

    try {
        const result = await fetch('/api/sd/samplers', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify(getSdRequestBody()),
        });

        if (!result.ok) {
            throw new Error('SD WebUI returned an error.');
        }

        return await result.json();
    } catch (error) {
        return [];
    }
}

async function loadSdcppModels() {
    if (!extension_settings.comfyui_gen.sdcpp_url) {
        return [{ value: '', text: 'N/A' }];
    }

    try {
        const result = await fetch('/api/sd/sdcpp/models', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify({ url: extension_settings.comfyui_gen.sdcpp_url }),
        });

        if (!result.ok) {
            return [{ value: '', text: 'N/A' }];
        }

        const data = await result.json();

        if (data?.data?.length > 0) {
            return data.data.map(model => ({ value: model.id, text: model.name || model.id }));
        }
    } catch (error) {
        console.error('Failed to load sd.cpp models:', error);
    }

    return [{ value: '', text: 'N/A' }];
}

async function loadSdcppSamplers() {
    // The sdcpp server does not provide an API for samplers, so we return the known list.
    return ['euler', 'euler_a', 'heun', 'dpm2', 'dpm++2s_a', 'dpm++2m', 'dpm++2mv2', 'ipndm', 'ipndm_v', 'lcm', 'ddim_trailing', 'tcd'];
}

async function loadDrawthingsSamplers() {
    // The app developer doesn't provide an API to get these yet
    return [
        'UniPC',
        'DPM++ 2M Karras',
        'Euler a',
        'DPM++ SDE Karras',
        'PLMS',
        'DDIM',
        'LCM',
        'Euler A Substep',
        'DPM++ SDE Substep',
        'TCD',
    ];
}

async function loadVladSamplers() {
    if (!extension_settings.comfyui_gen.vlad_url) {
        return [];
    }

    try {
        const result = await fetch('/api/sd/samplers', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify(getSdRequestBody()),
        });

        if (!result.ok) {
            throw new Error('SD.Next returned an error.');
        }

        return await result.json();
    } catch (error) {
        return [];
    }
}

async function loadNovelSamplers() {
    return [
        'k_euler_ancestral',
        'k_euler',
        'k_dpmpp_2m',
        'k_dpmpp_sde',
        'k_dpmpp_2s_ancestral',
        'k_dpm_fast',
        'ddim',
    ];
}

async function loadComfySamplers() {
    if (extension_settings.comfyui_gen.comfy_type === comfyTypes.runpod_serverless) {
        return ['N/A'];
    }
    if (!extension_settings.comfyui_gen.comfy_url) {
        return [];
    }

    try {
        const result = await fetch('/api/sd/comfy/samplers', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify({
                url: extension_settings.comfyui_gen.comfy_url,
            }),
        });
        if (!result.ok) {
            throw new Error('ComfyUI returned an error.');
        }
        return await result.json();
    } catch (error) {
        return [];
    }
}

async function loadModels() {
    const profile = getActiveGenerationProfile();
    $('#comfyui_gen_model').empty();
    let models = [];

    switch (extension_settings.comfyui_gen.source) {
        case sources.extras:
            models = await loadExtrasModels();
            break;
        case sources.horde:
            models = await loadHordeModels();
            break;
        case sources.auto:
            models = await loadAutoModels();
            break;
        case sources.sdcpp:
            models = await loadSdcppModels();
            break;
        case sources.drawthings:
            models = await loadDrawthingsModels();
            break;
        case sources.novel:
            models = await loadNovelModels();
            break;
        case sources.vlad:
            models = await loadVladModels();
            break;
        case sources.openai:
            models = await loadOpenAiModels();
            break;
        case sources.aimlapi:
            models = await loadAimlapiModels();
            break;
        case sources.comfy:
            models = await loadComfyModels();
            break;
        case sources.togetherai:
            models = await loadTogetherAIModels();
            break;
        case sources.pollinations:
            models = await loadPollinationsModels();
            break;
        case sources.stability:
            models = await loadStabilityModels();
            break;
        case sources.huggingface:
            models = [{ value: '', text: t`<Enter Model ID above>` }];
            break;
        case sources.chutes:
            models = await loadChutesModels();
            break;
        case sources.electronhub:
            models = await loadElectronHubModels();
            break;
        case sources.nanogpt:
            models = await loadNanoGPTModels();
            break;
        case sources.bfl:
            models = await loadBflModels();
            break;
        case sources.falai:
            models = await loadFalaiModels();
            break;
        case sources.xai:
            models = await loadXAIModels();
            break;
        case sources.google:
            models = await loadGoogleModels();
            break;
        case sources.zai:
            models = await loadZaiModels();
            break;
        case sources.openrouter:
            models = await loadOpenRouterModels();
            break;
        case sources.workersai:
            models = await loadWorkersAIImageModels();
            break;
    }

    if (extension_settings.comfyui_gen.source === sources.electronhub) {
        ensureElectronHubQualitySelect(models);
    }

    switchModelSpecificControls(profile.model);

    for (const model of models) {
        const option = document.createElement('option');
        option.innerText = model.text;
        option.value = model.value;
        option.selected = model.value === profile.model;
        $(option).data('model', model);
        $('#comfyui_gen_model').append(option);
    }

    if (!profile.model && models.length > 0) {
        profile.model = models[0].value;
        $('#comfyui_gen_model').val(profile.model).trigger('change');
    }
}

/**
 * Show or hide model-specific controls based on the selected model.
 * @param {string} modelId Model ID
 */
function switchModelSpecificControls(modelId) {
    const modelControls = $('.comfyui_gen_settings [data-comfyui-gen-model]');
    modelControls.hide();

    if (!modelId) {
        return;
    }

    modelControls.each(function () {
        const models = String($(this).attr('data-comfyui-gen-model') || '').split(',').map(m => m.trim());
        $(this).toggle(models.some(m => modelId.includes(m)));
    });
}

/**
 * Ensure the Electron Hub quality select is populated based on the selected model.
 * @param {any[]} models Array of models
 */
function ensureElectronHubQualitySelect(models) {
    try {
        const modelId = String(extension_settings.comfyui_gen.model || '');
        if (!modelId) return;

        const model = Array.isArray(models) ? models.find(m => String(m?.id) === modelId) : undefined;
        const qualities = Array.isArray(model?.qualities) ? model.qualities : undefined;

        const $qualityRow = $('#comfyui_gen_electronhub_quality_row');
        const $select = $('#comfyui_gen_electronhub_quality');

        $qualityRow.toggle(!!qualities && qualities.length > 0);
        $select.empty();

        if (!qualities || qualities.length === 0) {
            extension_settings.comfyui_gen.electronhub_quality = undefined;
            saveSettingsDebounced();
            return;
        }

        for (const q of qualities) {
            const opt = document.createElement('option');
            opt.value = String(q);
            opt.textContent = String(q);
            opt.selected = String(q) === String(extension_settings.comfyui_gen.electronhub_quality || '');
            $select.append(opt);
        }

        if (!$select.val()) {
            const first = String(qualities[0]);
            extension_settings.comfyui_gen.electronhub_quality = first;
            $select.val(first);
            saveSettingsDebounced();
        }
    } catch (e) {
        console.error(e);
    }
}

async function loadStabilityModels() {
    $('#comfyui_gen_stability_key').toggleClass('success', !!secret_state[SECRET_KEYS.STABILITY]);

    return [
        { value: 'stable-image-ultra', text: 'Stable Image Ultra' },
        { value: 'stable-image-core', text: 'Stable Image Core' },
        { value: 'stable-diffusion-3', text: 'Stable Diffusion 3' },
    ];
}

async function loadBflModels() {
    $('#comfyui_gen_bfl_key').toggleClass('success', !!secret_state[SECRET_KEYS.BFL]);

    return [
        { value: 'flux-pro-1.1-ultra', text: 'flux-pro-1.1-ultra' },
        { value: 'flux-pro-1.1', text: 'flux-pro-1.1' },
        { value: 'flux-pro', text: 'flux-pro' },
        { value: 'flux-dev', text: 'flux-dev' },
    ];
}

async function loadFalaiModels() {
    $('#comfyui_gen_falai_key').toggleClass('success', !!secret_state[SECRET_KEYS.FALAI]);

    const result = await fetch('/api/sd/falai/models', {
        method: 'POST',
        headers: getRequestHeaders({ omitContentType: true }),
    });

    if (result.ok) {
        return await result.json();
    }

    return [];
}

async function loadXAIModels() {
    return [
        { value: 'grok-imagine-image', text: 'grok-imagine-image' },
        { value: 'grok-imagine-image-pro', text: 'grok-imagine-image-pro' },
    ];
}

async function loadWorkersAIImageModels() {
    $('#comfyui_gen_cf_workers_key').toggleClass('success', !!secret_state[SECRET_KEYS.WORKERS_AI]);

    if (!secret_state[SECRET_KEYS.WORKERS_AI]) {
        return [];
    }

    if (!oai_settings.workers_ai_account_id) {
        toastr.warning('Workers AI account ID is required. Save it in the "API Connections" panel.', 'Image Generation');
        return [];
    }

    const result = await fetch('/api/sd/workersai/models', {
        method: 'POST',
        headers: getRequestHeaders(),
        body: JSON.stringify({
            account_id: oai_settings.workers_ai_account_id,
        }),
    });

    if (result.ok) {
        return await result.json();
    }

    return [];
}

async function loadPollinationsModels() {
    $('#comfyui_gen_pollinations_key').toggleClass('success', !!secret_state[SECRET_KEYS.POLLINATIONS]);

    const result = await fetch('/api/sd/pollinations/models', {
        method: 'POST',
        headers: getRequestHeaders({ omitContentType: true }),
    });

    if (result.ok) {
        return await result.json();
    }

    return [];
}

async function loadTogetherAIModels() {
    if (!secret_state[SECRET_KEYS.TOGETHERAI]) {
        console.debug('TogetherAI API key is not set.');
        return [];
    }

    const result = await fetch('/api/sd/together/models', {
        method: 'POST',
        headers: getRequestHeaders({ omitContentType: true }),
    });

    if (result.ok) {
        return await result.json();
    }

    return [];
}

async function loadChutesModels() {
    if (!secret_state[SECRET_KEYS.CHUTES]) {
        console.debug('Chutes API key is not set.');
        return [];
    }

    const result = await fetch('/api/sd/chutes/models', {
        method: 'POST',
        headers: getRequestHeaders({ omitContentType: true }),
    });

    if (result.ok) {
        const models = await result.json();
        console.debug('Loaded Chutes image models:', models);
        return models;
    }

    console.warn('Failed to load Chutes models:', result.status);
    return [];
}

async function loadElectronHubModels() {
    if (!secret_state[SECRET_KEYS.ELECTRONHUB]) {
        console.debug('Electron Hub API key is not set.');
        return [];
    }

    const result = await fetch('/api/sd/electronhub/models', {
        method: 'POST',
        headers: getRequestHeaders({ omitContentType: true }),
    });

    function getModelName(model) {
        const name = String(model?.name || model?.id || '');
        const premium = model?.premium_model ? ' | Premium' : '';
        let price = 'Unknown';
        if (model?.pricing?.type === 'per_image') {
            const coeff = Number(model.pricing.coefficient);
            if (!isNaN(coeff)) {
                price = `$${coeff}/image`;
            }
        }
        return `${name} | ${price}${premium}`;
    }

    if (result.ok) {
        /** @type {any[]} */
        const data = await result.json();
        return Array.isArray(data) ? data.map(m => ({ ...m, text: getModelName(m) })) : [];
    }

    return [];
}

async function loadNanoGPTModels() {
    if (!secret_state[SECRET_KEYS.NANOGPT]) {
        console.debug('NanoGPT API key is not set.');
        return [];
    }

    const result = await fetch('/api/sd/nanogpt/models', {
        method: 'POST',
        headers: getRequestHeaders({ omitContentType: true }),
    });

    if (result.ok) {
        return await result.json();
    }

    return [];
}

async function loadHordeModels() {
    const result = await fetch('/api/horde/sd-models', {
        method: 'POST',
        headers: getRequestHeaders({ omitContentType: true }),
    });


    if (result.ok) {
        const data = await result.json();
        data.sort((a, b) => b.count - a.count);
        return data.map(x => ({
            value: x.name,
            text: `${x.name} (ETA: ${x.eta}s, Queue: ${x.queued}, Workers: ${x.count})`,
        }));
    }

    return [];
}

async function loadExtrasModels() {
    if (!modules.includes('sd')) {
        return [];
    }

    const url = new URL(getApiUrl());
    url.pathname = '/api/image/model';
    const getCurrentModelResult = await doExtrasFetch(url);

    if (getCurrentModelResult.ok) {
        const data = await getCurrentModelResult.json();
        extension_settings.comfyui_gen.model = data.model;
    }

    url.pathname = '/api/image/models';
    const getModelsResult = await doExtrasFetch(url);

    if (getModelsResult.ok) {
        const data = await getModelsResult.json();
        return data.models.map(x => ({ value: x, text: x }));
    }

    return [];
}

async function loadAutoModels() {
    if (!extension_settings.comfyui_gen.auto_url) {
        return [];
    }

    try {
        const currentModel = await getAutoRemoteModel();

        if (currentModel) {
            extension_settings.comfyui_gen.model = currentModel;
        }

        const result = await fetch('/api/sd/models', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify(getSdRequestBody()),
        });

        if (!result.ok) {
            throw new Error('SD WebUI returned an error.');
        }

        const upscalers = await getAutoRemoteUpscalers();

        if (Array.isArray(upscalers) && upscalers.length > 0) {
            $('#comfyui_gen_hr_upscaler').empty();

            for (const upscaler of upscalers) {
                const option = document.createElement('option');
                option.innerText = upscaler;
                option.value = upscaler;
                option.selected = upscaler === extension_settings.comfyui_gen.hr_upscaler;
                $('#comfyui_gen_hr_upscaler').append(option);
            }
        }

        return await result.json();
    } catch (error) {
        return [];
    }
}

async function loadDrawthingsModels() {
    if (!extension_settings.comfyui_gen.drawthings_url) {
        return [];
    }

    try {
        const currentModel = await getDrawthingsRemoteModel();

        if (currentModel) {
            extension_settings.comfyui_gen.model = currentModel;
        }

        const data = [{ value: currentModel, text: currentModel }];


        const upscalers = await getDrawthingsRemoteUpscalers();

        if (Array.isArray(upscalers) && upscalers.length > 0) {
            $('#comfyui_gen_hr_upscaler').empty();

            for (const upscaler of upscalers) {
                const option = document.createElement('option');
                option.innerText = upscaler;
                option.value = upscaler;
                option.selected = upscaler === extension_settings.comfyui_gen.hr_upscaler;
                $('#comfyui_gen_hr_upscaler').append(option);
            }
        }

        return data;
    } catch (error) {
        console.log('Error loading DrawThings API models:', error);
        return [];
    }
}

async function loadOpenAiModels() {
    return [
        { value: 'gpt-image-2', text: 'gpt-image-2' },
        { value: 'gpt-image-2-2026-04-21', text: 'gpt-image-2-2026-04-21' },
        { value: 'gpt-image-1.5', text: 'gpt-image-1.5' },
        { value: 'gpt-image-1-mini', text: 'gpt-image-1-mini' },
        { value: 'gpt-image-1', text: 'gpt-image-1' },
        { value: 'chatgpt-image-latest', text: 'chatgpt-image-latest' },
        { value: 'dall-e-3', text: 'dall-e-3' },
        { value: 'dall-e-2', text: 'dall-e-2' },
        { value: 'sora-2', text: 'sora-2' },
        { value: 'sora-2-pro', text: 'sora-2-pro' },
    ];
}

async function loadAimlapiModels() {
    $('#comfyui_gen_aimlapi_key').toggleClass('success', !!secret_state[SECRET_KEYS.AIMLAPI]);

    const result = await fetch('/api/sd/aimlapi/models', {
        method: 'POST',
        headers: getRequestHeaders({ omitContentType: true }),
    });

    if (!result.ok) {
        return [];
    }

    const json = await result.json();

    return (json.data || []);
}

async function loadVladModels() {
    if (!extension_settings.comfyui_gen.vlad_url) {
        return [];
    }

    try {
        const currentModel = await getAutoRemoteModel();

        if (currentModel) {
            extension_settings.comfyui_gen.model = currentModel;
        }

        const result = await fetch('/api/sd/models', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify(getSdRequestBody()),
        });

        if (!result.ok) {
            throw new Error('SD WebUI returned an error.');
        }

        const upscalers = await getVladRemoteUpscalers();

        if (Array.isArray(upscalers) && upscalers.length > 0) {
            $('#comfyui_gen_hr_upscaler').empty();

            for (const upscaler of upscalers) {
                const option = document.createElement('option');
                option.innerText = upscaler;
                option.value = upscaler;
                option.selected = upscaler === extension_settings.comfyui_gen.hr_upscaler;
                $('#comfyui_gen_hr_upscaler').append(option);
            }
        }

        return await result.json();
    } catch (error) {
        return [];
    }
}

async function loadNovelModels() {
    return [
        {
            value: 'nai-diffusion-4-5-full',
            text: 'NAI Diffusion Anime V4.5 (Full)',
        },
        {
            value: 'nai-diffusion-4-5-curated',
            text: 'NAI Diffusion Anime V4.5 (Curated)',
        },
        {
            value: 'nai-diffusion-4-full',
            text: 'NAI Diffusion Anime V4 (Full)',
        },
        {
            value: 'nai-diffusion-4-curated-preview',
            text: 'NAI Diffusion Anime V4 (Curated)',
        },
        {
            value: 'nai-diffusion-3',
            text: 'NAI Diffusion Anime V3',
        },
        {
            value: 'nai-diffusion-2',
            text: 'NAI Diffusion Anime V2',
        },
        {
            value: 'nai-diffusion-furry-3',
            text: 'NAI Diffusion Furry V3',
        },
    ];
}

async function loadGoogleModels() {
    return [
        'imagen-4.0-generate-001',
        'imagen-4.0-ultra-generate-001',
        'imagen-4.0-fast-generate-001',
        'imagen-4.0-generate-preview-06-06',
        'imagen-4.0-fast-generate-preview-06-06',
        'imagen-4.0-ultra-generate-preview-06-06',
        'imagen-3.0-generate-002',
        'imagen-3.0-generate-001',
        'imagen-3.0-fast-generate-001',
        'imagen-3.0-capability-001',
        'imagegeneration@006',
        'imagegeneration@005',
        'imagegeneration@002',
        'veo-3.1-generate-preview',
        'veo-3.1-fast-generate-preview',
        'veo-3.0-generate-001',
        'veo-3.0-fast-generate-001',
        'veo-2.0-generate-001',
        'veo-2.0-generate-exp',
        'veo-2.0-generate-preview',
    ].map(name => ({ value: name, text: name }));
}

async function loadZaiModels() {
    return [
        { value: 'glm-image', text: 'GLM-Image' },
        { value: 'cogview-4-250304', text: 'CogView-4' },
        { value: 'cogvideox-3', text: 'CogVideoX-3' },
        { value: 'viduq1-text', text: 'Viduq1-Text' },
    ];
}

async function loadOpenRouterModels() {
    const result = await fetch('/api/openrouter/models/image', {
        method: 'POST',
        headers: getRequestHeaders({ omitContentType: true }),
    });

    if (result.ok) {
        return await result.json();
    }

    return [];
}

function loadNovelSchedulers() {
    return ['karras', 'native', 'exponential', 'polyexponential'];
}

async function loadComfyModels() {
    if (extension_settings.comfyui_gen.comfy_type === comfyTypes.runpod_serverless) {
        $('#comfyui_gen_runpod_key').toggleClass('success', !!secret_state[SECRET_KEYS.COMFY_RUNPOD]);
        return [
            { value: '', text: 'N/A' },
        ];
    }
    if (!extension_settings.comfyui_gen.comfy_url) {
        return [];
    }

    try {
        const result = await fetch('/api/sd/comfy/models', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify({
                url: extension_settings.comfyui_gen.comfy_url,
            }),
        });
        if (!result.ok) {
            throw new Error('ComfyUI returned an error.');
        }
        return await result.json();
    } catch (error) {
        return [];
    }
}

async function loadSchedulers() {
    const profile = getActiveGenerationProfile();
    $('#comfyui_gen_scheduler').empty();
    let schedulers = [];

    switch (extension_settings.comfyui_gen.source) {
        case sources.extras:
            schedulers = ['N/A'];
            break;
        case sources.horde:
            schedulers = ['N/A'];
            break;
        case sources.auto:
            schedulers = await getAutoRemoteSchedulers();
            break;
        case sources.sdcpp:
            schedulers = await loadSdcppSchedulers();
            break;
        case sources.novel:
            schedulers = loadNovelSchedulers();
            break;
        case sources.vlad:
            schedulers = ['N/A'];
            break;
        case sources.drawthings:
            schedulers = ['N/A'];
            break;
        case sources.openai:
            schedulers = ['N/A'];
            break;
        case sources.aimlapi:
            schedulers = ['N/A'];
            break;
        case sources.togetherai:
            schedulers = ['N/A'];
            break;
        case sources.pollinations:
            schedulers = ['N/A'];
            break;
        case sources.comfy:
            schedulers = await loadComfySchedulers();
            break;
        case sources.stability:
            schedulers = ['N/A'];
            break;
        case sources.huggingface:
            schedulers = ['N/A'];
            break;
        case sources.chutes:
            schedulers = ['N/A'];
            break;
        case sources.electronhub:
            schedulers = ['N/A'];
            break;
        case sources.nanogpt:
            schedulers = ['N/A'];
            break;
        case sources.bfl:
            schedulers = ['N/A'];
            break;
        case sources.falai:
            schedulers = ['N/A'];
            break;
        case sources.xai:
            schedulers = ['N/A'];
            break;
        case sources.google:
            schedulers = ['N/A'];
            break;
        case sources.zai:
            schedulers = ['N/A'];
            break;
        case sources.openrouter:
            schedulers = ['N/A'];
            break;
        case sources.workersai:
            schedulers = ['N/A'];
            break;
    }

    for (const scheduler of schedulers) {
        const option = document.createElement('option');
        option.innerText = scheduler;
        option.value = scheduler;
        option.selected = scheduler === profile.scheduler;
        $('#comfyui_gen_scheduler').append(option);
    }

    if (!profile.scheduler && schedulers.length > 0 && schedulers[0] !== 'N/A') {
        profile.scheduler = schedulers[0];
        $('#comfyui_gen_scheduler').val(profile.scheduler).trigger('change');
    }
}

async function loadComfySchedulers() {
    if (extension_settings.comfyui_gen.comfy_type === comfyTypes.runpod_serverless) {
        return ['N/A'];
    }
    if (!extension_settings.comfyui_gen.comfy_url) {
        return [];
    }

    try {
        const result = await fetch('/api/sd/comfy/schedulers', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify({
                url: extension_settings.comfyui_gen.comfy_url,
            }),
        });
        if (!result.ok) {
            throw new Error('ComfyUI returned an error.');
        }
        return await result.json();
    } catch (error) {
        return [];
    }
}

async function loadSdcppSchedulers() {
    // The sdcpp server does not provide an API for schedulers, so we return the known list.
    return ['discrete', 'karras', 'exponential', 'ays', 'gits', 'smoothstep', 'sgm_uniform', 'simple', 'kl_optimal', 'lcm'];
}

async function loadVaes() {
    const profile = getActiveGenerationProfile();
    $('#comfyui_gen_vae').empty();
    let vaes = [];

    switch (extension_settings.comfyui_gen.source) {
        case sources.extras:
            vaes = ['N/A'];
            break;
        case sources.horde:
            vaes = ['N/A'];
            break;
        case sources.auto:
            vaes = await loadAutoVaes();
            break;
        case sources.sdcpp:
            vaes = ['N/A'];
            break;
        case sources.novel:
            vaes = ['N/A'];
            break;
        case sources.vlad:
            vaes = ['N/A'];
            break;
        case sources.drawthings:
            vaes = ['N/A'];
            break;
        case sources.openai:
            vaes = ['N/A'];
            break;
        case sources.aimlapi:
            vaes = ['N/A'];
            break;
        case sources.togetherai:
            vaes = ['N/A'];
            break;
        case sources.pollinations:
            vaes = ['N/A'];
            break;
        case sources.comfy:
            vaes = await loadComfyVaes();
            break;
        case sources.stability:
            vaes = ['N/A'];
            break;
        case sources.huggingface:
            vaes = ['N/A'];
            break;
        case sources.chutes:
            vaes = ['N/A'];
            break;
        case sources.electronhub:
            vaes = ['N/A'];
            break;
        case sources.nanogpt:
            vaes = ['N/A'];
            break;
        case sources.bfl:
            vaes = ['N/A'];
            break;
        case sources.falai:
            vaes = ['N/A'];
            break;
        case sources.xai:
            vaes = ['N/A'];
            break;
        case sources.google:
            vaes = ['N/A'];
            break;
        case sources.zai:
            vaes = ['N/A'];
            break;
        case sources.openrouter:
            vaes = ['N/A'];
            break;
        case sources.workersai:
            vaes = ['N/A'];
            break;
    }

    for (const vae of vaes) {
        const option = document.createElement('option');
        option.innerText = vae;
        option.value = vae;
        option.selected = vae === profile.vae;
        $('#comfyui_gen_vae').append(option);
    }

    if (!profile.vae && vaes.length > 0 && vaes[0] !== 'N/A') {
        profile.vae = vaes[0];
        $('#comfyui_gen_vae').val(profile.vae).trigger('change');
    }
}

async function loadAutoVaes() {
    if (!extension_settings.comfyui_gen.auto_url) {
        return ['N/A'];
    }

    try {
        const result = await fetch('/api/sd/vaes', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify(getSdRequestBody()),
        });

        if (!result.ok) {
            throw new Error('SD WebUI returned an error.');
        }

        const data = await result.json();
        Array.isArray(data) && data.unshift(placeholderVae);
        return data;
    } catch (error) {
        return ['N/A'];
    }
}

async function loadComfyVaes() {
    if (extension_settings.comfyui_gen.comfy_type === comfyTypes.runpod_serverless) {
        return ['N/A'];
    }
    if (!extension_settings.comfyui_gen.comfy_url) {
        return [];
    }

    try {
        const result = await fetch('/api/sd/comfy/vaes', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify({
                url: extension_settings.comfyui_gen.comfy_url,
            }),
        });
        if (!result.ok) {
            throw new Error('ComfyUI returned an error.');
        }
        return await result.json();
    } catch (error) {
        return [];
    }
}

async function loadComfyWorkflows() {
    const profile = getActiveGenerationProfile();
    try {
        $('#comfyui_gen_comfy_workflow').empty();
        const result = await fetch('/api/sd/comfy/workflows', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify({
                url: extension_settings.comfyui_gen.comfy_url,
            }),
        });
        if (!result.ok) {
            throw new Error('ComfyUI returned an error.');
        }
        const workflows = await result.json();
        for (const workflow of workflows) {
            const option = document.createElement('option');
            option.innerText = workflow;
            option.value = workflow;
            option.selected = workflow === profile.comfy_workflow;
            $('#comfyui_gen_comfy_workflow').append(option);
        }
    } catch (error) {
        console.error(`Could not load ComfyUI workflows: ${error.message}`);
    }
}

function getGenerationType(prompt, profile) {
    let mode = generationMode.FREE;

    for (const [key, values] of Object.entries(triggerWords)) {
        for (const value of values) {
            if (value.toLowerCase() === prompt.toLowerCase().trim()) {
                mode = Number(key);
                break;
            }
        }
    }

    if (profile.multimodal_captioning && multimodalMap[mode] !== undefined) {
        mode = multimodalMap[mode];
    }

    if (mode === generationMode.FREE && profile.free_extend) {
        mode = generationMode.FREE_EXTENDED;
    }

    return mode;
}

function getQuietPrompt(mode, trigger, profile) {
    if (mode === generationMode.FREE) {
        return trigger;
    }

    return stringFormat(profile.prompts[mode], trigger);
}

/**
 * Sanitizes generated prompt for image generation.
 * @param {string} str String to process
 * @returns {string} Processed reply
 */
function processReply(str) {
    if (!str) {
        return '';
    }
    return String(str);
}

function extractPromptFromJson(response) {
    const text = String(response ?? '').trim();

    for (let start = 0; start < text.length; start++) {
        if (text[start] !== '{') {
            continue;
        }

        let depth = 0;
        let inString = false;
        let escaped = false;

        for (let end = start; end < text.length; end++) {
            const character = text[end];

            if (inString) {
                if (escaped) {
                    escaped = false;
                } else if (character === '\\') {
                    escaped = true;
                } else if (character === '"') {
                    inString = false;
                }
                continue;
            }

            if (character === '"') {
                inString = true;
            } else if (character === '{') {
                depth++;
            } else if (character === '}') {
                depth--;
                if (depth === 0) {
                    try {
                        const parsed = JSON.parse(text.slice(start, end + 1));
                        if (typeof parsed.prompt === 'string' && parsed.prompt.trim()) {
                            return parsed.prompt.trim();
                        }
                    } catch {
                        // Continue searching in case the response contains prose before the JSON.
                    }
                    break;
                }
            }
        }
    }

    throw new Error('The LLM response must contain a JSON object with a non-empty "prompt" string.');
}

function getRawLastMessage(mediaType = 'image') {
    const getLastUsableMessage = () => {
        for (const message of context.chat.slice().reverse()) {
            if (message.is_system) {
                continue;
            }

            return {
                mes: message.mes,
                original_avatar: message.original_avatar,
            };
        }

        const ui = getGenerationUiLabels(mediaType);
        toastr.warning('No usable messages found.', ui.title);
        throw new Error('No usable messages found.');
    };

    const context = getContext();
    const lastMessage = getLastUsableMessage();
    const character = context.groupId
        ? context.characters.find(c => c.avatar === lastMessage.original_avatar)
        : context.characters[context.characterId];

    if (!character) {
        console.debug('Character not found, using raw message.');
        return processReply(lastMessage.mes);
    }

    return `((${processReply(lastMessage.mes)})), (${processReply(character.scenario)}:0.7), (${processReply(character.description)}:0.5)`;
}

/**
 * Ensure that the selected option exists in the dropdown.
 * @param {string} setting Setting key
 * @param {string} selector Dropdown selector
 * @returns {void}
 */
function ensureSelectionExists(setting, selector) {
    /** @type {HTMLSelectElement} */
    const selectElement = document.querySelector(selector);
    if (!selectElement) {
        return;
    }
    const options = Array.from(selectElement.options);
    const value = extension_settings.comfyui_gen[setting];
    if (selectElement.selectedOptions.length && !options.some(option => option.value === value)) {
        extension_settings.comfyui_gen[setting] = selectElement.selectedOptions[0].value;
    }
}

async function unloadComfyModelsOnCancel() {
    if (extension_settings.comfyui_gen.source !== sources.comfy) {
        return;
    }

    const vramDebugPrompt = {
        prompt: {
            '1': {
                class_type: 'VRAM_Debug',
                inputs: {
                    empty_cache: true,
                    gc_collect: true,
                    unload_all_models: true,
                },
            },
        },
    };

    try {
        const targetUrl = `${String(extension_settings.comfyui_gen.comfy_url || 'http://127.0.0.1:8188').replace(/\/+$/, '')}/prompt`;
        await fetch(targetUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(vramDebugPrompt),
        });
    } catch {
        // 무시
    }
}

function getKoboldCppEndpointUrl(endpoint) {
    const server = textgenerationwebui_settings.server_urls[textgen_types.KOBOLDCPP];
    if (!server) {
        throw new Error('KoboldCpp server URL is not set.');
    }

    const url = new URL(server);
    const basePath = url.pathname
        .replace(/\/(?:api\/)?v1\/?$/i, '')
        .replace(/\/api\/?$/i, '')
        .replace(/\/+$/, '');
    url.pathname = `${basePath}/${endpoint}`;
    url.search = '';
    url.hash = '';
    return url.toString();
}

function getKoboldCppRequestHeaders() {
    const headers = { 'Content-Type': 'application/json' };
    const apiKey = secret_state[SECRET_KEYS.KOBOLDCPP];
    if (apiKey) {
        headers.Authorization = `Bearer ${apiKey}`;
    }
    return headers;
}

async function unloadKoboldCppModel(signal) {
    const headers = getKoboldCppRequestHeaders();
    const unloadUrl = getKoboldCppEndpointUrl('api/admin/reload_config');
    const unloadResponse = await fetch(unloadUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({ filename: 'unload_model' }),
        signal,
    });

    let unloadResult;
    try {
        unloadResult = await unloadResponse.json();
    } catch (error) {
        throw new Error(`KoboldCpp returned an invalid response while unloading its model: ${error.message}`);
    }

    if (!unloadResponse.ok || unloadResult?.success !== true) {
        throw new Error('KoboldCpp rejected the model unload request. Enable Admin and Admin Directory in KoboldCpp, and make its admin password match the KoboldCpp API key saved in SillyTavern.');
    }

    const modelStatusUrl = getKoboldCppEndpointUrl('v1/model');
    const timeoutAt = Date.now() + 60000;
    let lastStatusError;

    while (Date.now() < timeoutAt) {
        signal?.throwIfAborted();
        try {
            const statusResponse = await fetch(modelStatusUrl, { headers, signal });
            if (statusResponse.ok) {
                const status = await statusResponse.json();
                if (status.result === 'inactive') {
                    return;
                }
            }
        } catch (error) {
            if (signal?.aborted) {
                throw error;
            }
            lastStatusError = error;
        }
        await delay(1000);
    }

    const reason = lastStatusError ? ` Last status error: ${lastStatusError.message}` : '';
    throw new Error(`Timed out waiting for KoboldCpp to unload its model.${reason}`);
}

async function unloadOllamaModel(signal) {
    const server = textgenerationwebui_settings.server_urls[textgen_types.OLLAMA];
    const model = textgenerationwebui_settings.ollama_model;
    if (!server) {
        throw new Error('Ollama server URL is not set.');
    }
    if (!model) {
        throw new Error('No Ollama model is selected.');
    }

    const url = new URL(server);
    const basePath = url.pathname
        .replace(/\/(?:api\/)?v1\/?$/i, '')
        .replace(/\/api\/?$/i, '')
        .replace(/\/+$/, '');
    url.pathname = `${basePath}/api/generate`;
    url.search = '';
    url.hash = '';

    const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            model,
            stream: false,
            keep_alive: 0,
        }),
        signal,
    });

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Ollama rejected the model unload request: ${errorText || response.statusText}`);
    }

    const result = await response.json();
    if (result?.error) {
        throw new Error(`Ollama failed to unload its model: ${result.error}`);
    }
}

/**
 * Generates an image based on the given trigger word.
 * @param {string} initiator The initiator of the image generation
 * @param {Record<string, object>} args Command arguments
 * @param {string} trigger Subject trigger word
 * @param {string} [message] Chat message
 * @param {function} [callback] Callback function
 * @returns {Promise<string|undefined>} Image path
 * @throws {Error} If the prompt or image generation fails
 */
async function generatePicture(initiator, args, trigger, message, callback, mediaType = 'image') {
    mediaType = mediaType === 'video' ? 'video' : 'image';
    const profile = structuredClone(getGenerationProfile(mediaType));
    const ui = getGenerationUiLabels(mediaType);
    if (!trigger || trigger.trim().length === 0) {
        console.log('Trigger word empty, aborting');
        return;
    }

    if (mediaType === 'video' && extension_settings.comfyui_gen.source !== sources.comfy) {
        toastr.error('Video generation requires the ComfyUI source.', 'Video Generation');
        return;
    }

    if (!isValidState()) {
        toastr.warning(ui.unavailable, ui.title);
        return;
    }

    ensureSelectionExists('sampler', '#comfyui_gen_sampler');
    ensureSelectionExists('model', '#comfyui_gen_model');

    trigger = trigger.trim();
    const generationType = getGenerationType(trigger, profile);
    const generationTypeKey = Object.keys(generationMode).find(key => generationMode[key] === generationType);
    console.log(`${ui.title} mode ${generationTypeKey} triggered with "${trigger}"`);

    const quietPrompt = getQuietPrompt(generationType, trigger, profile);
    const context = getContext();

    let characterName = context.groupId
        ? context.groups[Object.keys(context.groups).filter(x => context.groups[x].id === context.groupId)[0]]?.id?.toString()
        : context.characters[context.characterId]?.name;

    if (generationType === generationMode.BACKGROUND) {
        const callbackOriginal = callback;
        callback = async function (prompt, imagePath, generationType, _negativePromptPrefix, _initiator, prefixedPrompt, format) {
            const imgUrl = `url("${encodeURI(imagePath)}")`;
            await eventSource.emit(event_types.FORCE_SET_BACKGROUND, { url: imgUrl, path: imagePath });

            if (typeof callbackOriginal === 'function') {
                await callbackOriginal(prompt, imagePath, generationType, negativePromptPrefix, initiator, prefixedPrompt, format);
            } else {
                await sendMessage(prompt, imagePath, generationType, negativePromptPrefix, initiator, prefixedPrompt, format);
            }
        };
    }

    if (isTrueBoolean(args?.quiet)) {
        callback = () => { };
    }

    if (isFalseBoolean(args?.gallery)) {
        characterName = '';
    }

    const dimensions = setTypeSpecificDimensions(generationType, null, profile);
    const abortController = new AbortController();
    let negativePromptPrefix = args?.negative || '';
    let imagePath = '';

    const stopListener = () => {
        abortController.abort('Aborted by user');
        unloadComfyModelsOnCancel();
    };

    let loaderHandle = ActionLoaderHandle.EMPTY;

    try {
        const combineNegatives = (prefix) => { negativePromptPrefix = combinePrefixes(negativePromptPrefix, prefix); };

        // generate the text prompt for the image
        let prompt = await getPrompt(generationType, message, trigger, quietPrompt, combineNegatives, profile, mediaType);
        console.log('Processed image prompt:', prompt);

        // Extension hook for prompt processing
        const eventData = { prompt, generationType, message, trigger };
        await eventSource.emit(event_types.SD_PROMPT_PROCESSING, eventData);
        prompt = eventData.prompt; // Allow extensions to modify the prompt

        if (typeof args?._abortController?.addEventListener === 'function') {
            args._abortController.addEventListener('abort', stopListener);
        }

        // Show non-blocking stoppable toast for this generation
        loaderHandle = loader.show({
            blocking: false,
            slug: `${MODULE_NAME}-${mediaType}-generation`,
            title: ui.title,
            message: ui.generating,
            onStop: stopListener,
        });

        if (
            extension_settings.comfyui_gen.unload_chat_model_before_generation
            && extension_settings.comfyui_gen.source === sources.comfy
            && main_api === 'textgenerationwebui'
        ) {
            if (textgenerationwebui_settings.type === textgen_types.KOBOLDCPP) {
                console.info('Unloading the KoboldCpp model before ComfyUI generation.');
                await unloadKoboldCppModel(abortController.signal);
            } else if (textgenerationwebui_settings.type === textgen_types.OLLAMA) {
                console.info('Unloading the Ollama model before ComfyUI generation.');
                await unloadOllamaModel(abortController.signal);
            }
        }

        // generate the image
        imagePath = await sendGenerationRequest(generationType, prompt, negativePromptPrefix, characterName, callback, initiator, abortController.signal, mediaType, profile);
    } catch (err) {
        // Check if this was an intentional abort by user
        if (abortController.signal.aborted) {
            console.log('SD: Image generation aborted by user');
            toastr.info(ui.stopped, ui.title);
            return;
        }

        console.trace(err);
        // errors here are most likely due to text generation failure
        // sendGenerationRequest mostly deals with its own errors
        const reason = err.error?.message || err.message || 'Unknown error';
        const errorText = `${ui.promptFailed} ${reason}`;
        toastr.error(errorText, ui.title);
        throw new Error(errorText);
    } finally {
        restoreOriginalDimensions(dimensions, profile);
        await loaderHandle.hide();
    }

    return imagePath;
}

/**
 * Adjusts image generation dimensions based on the generation type and/or previous media attachment.
 * @param {number} generationType The type of image generation to perform, used to determine dimension adjustments
 * @param {MediaAttachment} [mediaAttachment] Media attachment to base dimension adjustments on
 * @returns {{height: number, width: number}} Previous dimensions before modification
 */
function setTypeSpecificDimensions(generationType, mediaAttachment = null, profile = getActiveGenerationProfile()) {
    const prevSDHeight = profile.height;
    const prevSDWidth = profile.width;
    const aspectRatio = profile.width / profile.height;

    // 1. If there's a media attachment, match its previous dimensions
    // 2. Face images are always portrait (pun intended) - increase height if needed
    // 3. Background images are always landscape - increase width if needed
    if (Number.isInteger(mediaAttachment?.width) && Number.isInteger(mediaAttachment?.height)) {
        profile.width = mediaAttachment.width;
        profile.height = mediaAttachment.height;
    } else if ((generationType === generationMode.FACE || generationType === generationMode.FACE_MULTIMODAL) && aspectRatio >= 1) {
        // Round to nearest multiple of 64
        profile.height = Math.round(profile.width * 1.5 / 64) * 64;
    } else if (generationType === generationMode.BACKGROUND && aspectRatio <= 1) {
        // Round to nearest multiple of 64
        profile.width = Math.round(profile.height * 1.8 / 64) * 64;
    }

    if (profile.snap) {
        // Force to use roughly the same pixel count as before rescaling
        const prevPixelCount = prevSDHeight * prevSDWidth;
        const newPixelCount = profile.height * profile.width;

        if (prevPixelCount !== newPixelCount) {
            const ratio = Math.sqrt(prevPixelCount / newPixelCount);
            profile.height = Math.round(profile.height * ratio / 64) * 64;
            profile.width = Math.round(profile.width * ratio / 64) * 64;
            console.log(`Pixel counts after rescaling: ${prevPixelCount} -> ${newPixelCount} (ratio: ${ratio})`);

            const resolution = resolutionOptions[getClosestKnownResolution(profile)];
            if (resolution) {
                profile.height = resolution.height;
                profile.width = resolution.width;
                console.log('Snap to resolution', JSON.stringify(resolution));
            } else {
                console.warn('Snap to resolution failed, using custom dimensions');
            }
        }
    }

    return { height: prevSDHeight, width: prevSDWidth };
}

/**
 * Restores the original image generation dimensions after generation is complete.
 * @param {{height: number, width: number}} savedParams The original dimensions to restore
 */
function restoreOriginalDimensions(savedParams, profile = getActiveGenerationProfile()) {
    profile.height = savedParams.height;
    profile.width = savedParams.width;
}

/**
 * Generates a prompt for image generation.
 * @param {number} generationType The type of image generation to perform.
 * @param {string} message A message text to use for the image generation.
 * @param {string} trigger A trigger string to use for the image generation.
 * @param {string} quietPrompt A quiet prompt to use for the image generation.
 * @param {function} combineNegatives A function that combines the negative prompt with other prompts.
 * @returns {Promise<string>} - A promise that resolves when the prompt generation completes.
 */
async function getPrompt(generationType, message, trigger, quietPrompt, combineNegatives, profile, mediaType = 'image') {
    let prompt;
    console.log('getPrompt: Generation mode', generationType, 'triggered with', trigger);
    switch (generationType) {
        case generationMode.RAW_LAST:
            prompt = message || getRawLastMessage(mediaType);
            break;
        case generationMode.FREE:
            prompt = generateFreeModePrompt(trigger.trim(), combineNegatives);
            break;
        case generationMode.FACE_MULTIMODAL:
        case generationMode.CHARACTER_MULTIMODAL:
        case generationMode.USER_MULTIMODAL:
            prompt = await generateMultimodalPrompt(generationType, quietPrompt, mediaType);
            break;
        default:
            prompt = await generatePrompt(quietPrompt, mediaType);
            break;
    }

    if (generationType === generationMode.FREE_EXTENDED) {
        prompt = generateFreeModePrompt(prompt.trim(), combineNegatives);
    }

    if (generationType !== generationMode.FREE) {
        prompt = await refinePrompt(prompt, null, profile, mediaType);
    }

    return prompt;
}

/**
 * Generates a free prompt with a character-specific prompt prefix support.
 * @param {string} trigger - The prompt to use for the image generation.
 * @param {function} combineNegatives - A function that combines the negative prompt with other prompts.
 * @returns {string}
 */
function generateFreeModePrompt(trigger, combineNegatives) {
    return trigger
        .replace(/^char(\s|,)|{{comfyuiGenCharPrefix}}/gi, (_, suffix) => {
            const getLastCharacterKey = () => {
                if (typeof this_chid !== 'undefined') {
                    return getCharaFilename(this_chid);
                }
                const context = getContext();
                for (let i = context.chat.length - 1; i >= 0; i--) {
                    const message = context.chat[i];
                    if (!message.is_user && !message.is_system && typeof message.original_avatar === 'string') {
                        return message.original_avatar.replace(/\.[^/.]+$/, '');
                    }
                }
                return '';
            };

            const key = getLastCharacterKey();
            const value = (extension_settings.comfyui_gen.character_prompts[key] || '').trim();
            const negativeValue = (extension_settings.comfyui_gen.character_negative_prompts[key] || '').trim();
            typeof combineNegatives === 'function' && negativeValue ? combineNegatives(negativeValue) : void 0;
            return value ? combinePrefixes(value, (suffix || '')) : '';
        });
}

/**
 * Generates a prompt using multimodal captioning.
 * @param {number} generationType - The type of image generation to perform.
 * @param {string} quietPrompt - The prompt to use for the image generation.
 */
async function generateMultimodalPrompt(generationType, quietPrompt, mediaType = 'image') {
    const ui = getGenerationUiLabels(mediaType);
    let avatarUrl;

    if (generationType === generationMode.USER_MULTIMODAL) {
        avatarUrl = getUserAvatarUrl();
    }

    if (generationType === generationMode.CHARACTER_MULTIMODAL || generationType === generationMode.FACE_MULTIMODAL) {
        avatarUrl = getCharacterAvatarUrl();
    }

    try {
        const toast = toastr.info('Generating multimodal caption...', ui.title);
        const response = await fetch(avatarUrl);

        if (!response.ok) {
            throw new Error('Could not fetch avatar image.');
        }

        const avatarBlob = await response.blob();
        const avatarBase64 = await getBase64Async(avatarBlob);

        const caption = await getMultimodalCaption(avatarBase64, quietPrompt);
        toastr.clear(toast);

        if (!caption) {
            throw new Error('No caption returned from the API.');
        }

        return caption;
    } catch (error) {
        console.error(error);
        toastr.error(ui.captionFailed, ui.title);
        throw new Error('Multimodal captioning failed.');
    }
}

function getCharacterAvatarUrl() {
    const context = getContext();

    if (context.groupId) {
        const groupMembers = context.groups.find(x => x.id === context.groupId)?.members;
        const lastMessageAvatar = context.chat?.filter(x => !x.is_system && !x.is_user)?.slice(-1)[0]?.original_avatar;
        const randomMemberAvatar = Array.isArray(groupMembers) ? groupMembers[Math.floor(Math.random() * groupMembers.length)] : null;
        const avatarToUse = lastMessageAvatar || randomMemberAvatar;
        return formatCharacterAvatar(avatarToUse);
    } else {
        return getCharacterAvatar(context.characterId);
    }
}

function getGroupMemberAvatarUrl(memberNumber) {
    const context = getContext();

    if (!context.groupId) {
        return memberNumber === 1 ? getCharacterAvatar(context.characterId) : null;
    }

    const groupMembers = context.groups.find(x => x.id === context.groupId)?.members;
    const avatar = groupMembers?.[memberNumber - 1];
    return avatar ? formatCharacterAvatar(avatar) : null;
}

async function getGroupMemberAvatarBase64(memberNumber) {
    const avatarUrl = getGroupMemberAvatarUrl(memberNumber);
    if (!avatarUrl) {
        return PNG_PIXEL;
    }

    const response = await fetch(avatarUrl);
    if (!response.ok) {
        return PNG_PIXEL;
    }

    const avatarBlob = await response.blob();
    const avatarBase64DataUrl = await getBase64Async(avatarBlob);
    return avatarBase64DataUrl.split(',')[1];
}

function getUserAvatarUrl() {
    return getUserAvatar(user_avatar);
}

/**
 * Generates a prompt using the main LLM API.
 * @param {string} quietPrompt - The prompt to use for the image generation.
 * @returns {Promise<string>} - A promise that resolves when the prompt generation completes.
 */
async function generatePrompt(quietPrompt, mediaType = 'image') {
    const ui = getGenerationUiLabels(mediaType);
    const toast = toastr.info(ui.promptGenerating, ui.title);
    const marker = `__COMFYUI_GEN_PROMPT_${Date.now()}_${Math.random().toString(36).slice(2)}__`;
    const useInstructFormatting = power_user.instruct.enabled && main_api !== 'openai' && main_api !== 'novel';
    const promptBias = useInstructFormatting ? getBiasStrings('', 'quiet').promptBias : '';
    const systemPrefix = useInstructFormatting
        ? formatInstructModePrompt('', false, promptBias, name1, name2, true, false)
        : '';
    const assistantPrefix = useInstructFormatting
        ? formatInstructModePrompt('', false, promptBias, name1, name2, true, true)
        : '';
    const onPromptReady = (eventData) => {
        if (typeof eventData.prompt !== 'string' || !eventData.prompt.includes(marker)) {
            return;
        }

        let prompt = eventData.prompt.replaceAll(marker, '');
        if (useInstructFormatting) {
            if (systemPrefix && prompt.endsWith(systemPrefix)) {
                prompt = prompt.slice(0, -systemPrefix.length) + assistantPrefix;
            } else if (systemPrefix) {
                console.warn('ComfyUI prompt: Could not replace the quiet prefix with the assistant prefix.');
            } else {
                prompt += assistantPrefix;
            }
        }
        eventData.prompt = prompt;
    };
    const onChatPromptReady = (eventData) => {
        if (!Array.isArray(eventData.chat)) {
            return;
        }

        for (const message of eventData.chat) {
            if (typeof message.content === 'string') {
                message.content = message.content.replaceAll(marker, '');
            }
        }
    };

    eventSource.on(event_types.GENERATE_AFTER_COMBINE_PROMPTS, onPromptReady);
    eventSource.on(event_types.CHAT_COMPLETION_PROMPT_READY, onChatPromptReady);
    let reply;
    try {
        const outputFormat = [
            'Final output format (mandatory): Return one valid JSON object and nothing else.',
            'The object must have a single string property named "prompt" containing only the complete media-generation prompt.',
            'Do not include explanations, labels, or Markdown outside the JSON. Escape quotes, backslashes, and line breaks as required by JSON.',
        ].join(' ');
        reply = await generateQuietPrompt({ quietPrompt: `${quietPrompt}\n\n${outputFormat}\n${marker}` });
    } finally {
        eventSource.removeListener(event_types.GENERATE_AFTER_COMBINE_PROMPTS, onPromptReady);
        eventSource.removeListener(event_types.CHAT_COMPLETION_PROMPT_READY, onChatPromptReady);
    }
    toastr.clear(toast);
    const processedReply = processReply(extractPromptFromJson(reply));

    if (!processedReply) {
        toastr.error(ui.promptEmpty, ui.title);
        throw new Error(ui.promptFailed);
    }

    return processedReply;
}

/**
 * Sends a request to image generation endpoint and processes the result.
 * @param {number} generationType Type of image generation
 * @param {string} prompt Prompt to be used for image generation
 * @param {string} additionalNegativePrefix Additional negative prompt to be used for image generation
 * @param {string} characterName Name of the character
 * @param {function} callback Callback function to be called after image generation
 * @param {string} initiator The initiator of the image generation
 * @param {AbortSignal} signal Abort signal to cancel the request
 * @returns
 */
async function sendGenerationRequest(generationType, prompt, additionalNegativePrefix, characterName, callback, initiator, signal, mediaType = 'image', profileOverride) {
    const profile = profileOverride ?? getGenerationProfile(mediaType);
    const ui = getGenerationUiLabels(mediaType);
    const noCharPrefix = [generationMode.FREE, generationMode.BACKGROUND, generationMode.USER, generationMode.USER_MULTIMODAL, generationMode.FREE_EXTENDED];
    const isCharChat = this_chid !== undefined && !selected_group;
    const ignoreNoCharForSwipe = initiator === initiators.swipe && isCharChat;

    const skipCharPrefix = !ignoreNoCharForSwipe && noCharPrefix.includes(generationType);

    const prefix = skipCharPrefix
        ? profile.prompt_prefix
        : combinePrefixes(profile.prompt_prefix, getCharacterPrefix());

    const negativePrefix = skipCharPrefix
        ? profile.negative_prompt
        : combinePrefixes(profile.negative_prompt, getCharacterNegativePrefix());

    const prefixedPrompt = substituteParams(combinePrefixes(prefix, prompt, '{prompt}'));
    const negativePrompt = substituteParams(combinePrefixes(additionalNegativePrefix, negativePrefix));

    let result = { format: '', data: '' };
    const currentChatId = getCurrentChatId();

    try {
        switch (extension_settings.comfyui_gen.source) {
            case sources.extras:
                result = await generateExtrasImage(prefixedPrompt, negativePrompt, signal);
                break;
            case sources.horde:
                result = await generateHordeImage(prefixedPrompt, negativePrompt, signal);
                break;
            case sources.vlad:
                result = await generateAutoImage(prefixedPrompt, negativePrompt, signal);
                break;
            case sources.drawthings:
                result = await generateDrawthingsImage(prefixedPrompt, negativePrompt, signal);
                break;
            case sources.auto:
                result = await generateAutoImage(prefixedPrompt, negativePrompt, signal);
                break;
            case sources.sdcpp:
                result = await generateSdcppImage(prefixedPrompt, negativePrompt, signal);
                break;
            case sources.novel:
                result = await generateNovelImage(prefixedPrompt, negativePrompt, signal);
                break;
            case sources.openai:
                result = await generateOpenAiImage(prefixedPrompt, signal);
                break;
            case sources.aimlapi:
                result = await generateAimlapiImage(prefixedPrompt, signal);
                break;
            case sources.comfy:
                switch (extension_settings.comfyui_gen.comfy_type) {
                    case comfyTypes.runpod_serverless:
                        result = await generateComfyRunPodImage(prefixedPrompt, negativePrompt, signal, profile);
                        break;
                    case comfyTypes.standard:
                        result = await generateComfyImage(prefixedPrompt, negativePrompt, signal, profile);
                        break;
                    default:
                        throw new Error('Unknown comfyUI server type.');
                }
                break;
            case sources.togetherai:
                result = await generateTogetherAIImage(prefixedPrompt, negativePrompt, signal);
                break;
            case sources.pollinations:
                result = await generatePollinationsImage(prefixedPrompt, negativePrompt, signal);
                break;
            case sources.stability:
                result = await generateStabilityImage(prefixedPrompt, negativePrompt, signal);
                break;
            case sources.huggingface:
                result = await generateHuggingFaceImage(prefixedPrompt, signal);
                break;
            case sources.chutes:
                result = await generateChutesImage(prefixedPrompt, negativePrompt, signal);
                break;
            case sources.electronhub:
                result = await generateElectronHubImage(prefixedPrompt, signal);
                break;
            case sources.nanogpt:
                result = await generateNanoGPTImage(prefixedPrompt, negativePrompt, signal);
                break;
            case sources.bfl:
                result = await generateBflImage(prefixedPrompt, signal);
                break;
            case sources.falai:
                result = await generateFalaiImage(prefixedPrompt, negativePrompt, signal);
                break;
            case sources.xai:
                result = await generateXAIImage(prefixedPrompt, negativePrompt, signal);
                break;
            case sources.google:
                result = await generateGoogleImage(prefixedPrompt, negativePrompt, signal);
                break;
            case sources.zai:
                result = await generateZaiImage(prefixedPrompt, signal);
                break;
            case sources.openrouter:
                result = await generateOpenRouterImage(prefixedPrompt, signal);
                break;
            case sources.workersai:
                result = await generateWorkersAIImage(prefixedPrompt, negativePrompt, signal);
                break;
        }

        if (!result.data) {
            throw new Error('Endpoint did not return image data.');
        }
    } catch (err) {
        // Check if this was an intentional abort by user
        if (signal?.aborted) {
            console.log('SD: Image generation aborted by user');
            toastr.info(ui.stopped, ui.title);
            return;
        }

        console.error('Image generation request error: ', err);
        toastr.error(`${ui.failed}\n\n${String(err)}`, ui.title);
        return;
    }

    if (currentChatId !== getCurrentChatId()) {
        console.warn('Chat changed, aborting SD result saving');
        toastr.warning(ui.discarded, ui.title);
        return;
    }

    const filename = characterName ? `${characterName}_${humanizedDateTime()}` : humanizedDateTime();
    const base64Image = await saveBase64AsFile(result.data, characterName, filename, result.format);
    callback
        ? await callback(prompt, base64Image, generationType, additionalNegativePrefix, initiator, prefixedPrompt, result.format)
        : await sendMessage(prompt, base64Image, generationType, additionalNegativePrefix, initiator, prefixedPrompt, result.format);
    return base64Image;
}

/**
 * Generates an image using the TogetherAI API.
 * @param {string} prompt - The main instruction used to guide the image generation.
 * @param {string} negativePrompt - The instruction used to restrict the image generation.
 * @param {AbortSignal} signal - An AbortSignal object that can be used to cancel the request.
 * @returns {Promise<{format: string, data: string}>} - A promise that resolves when the image generation and processing are complete.
 */
async function generateTogetherAIImage(prompt, negativePrompt, signal) {
    const result = await fetch('/api/sd/together/generate', {
        method: 'POST',
        headers: getRequestHeaders(),
        signal: signal,
        body: JSON.stringify({
            prompt: prompt,
            negative_prompt: negativePrompt,
            model: extension_settings.comfyui_gen.model,
            steps: extension_settings.comfyui_gen.steps,
            width: extension_settings.comfyui_gen.width,
            height: extension_settings.comfyui_gen.height,
            seed: extension_settings.comfyui_gen.seed >= 0 ? extension_settings.comfyui_gen.seed : undefined,
        }),
    });

    if (result.ok) {
        return await result.json();
    } else {
        const text = await result.text();
        throw new Error(text);
    }
}

/**
 * Generates an image using the Pollinations API.
 * @param {string} prompt - The main instruction used to guide the image generation.
 * @param {string} negativePrompt - The instruction used to restrict the image generation.
 * @param {AbortSignal} signal - An AbortSignal object that can be used to cancel the request.
 * @returns {Promise<{format: string, data: string}>} - A promise that resolves when the image generation and processing are complete.
 */
async function generatePollinationsImage(prompt, negativePrompt, signal) {
    const result = await fetch('/api/sd/pollinations/generate', {
        method: 'POST',
        headers: getRequestHeaders(),
        signal: signal,
        body: JSON.stringify({
            prompt: prompt,
            negative_prompt: negativePrompt,
            model: extension_settings.comfyui_gen.model,
            width: extension_settings.comfyui_gen.width,
            height: extension_settings.comfyui_gen.height,
            enhance: extension_settings.comfyui_gen.pollinations_enhance,
            seed: extension_settings.comfyui_gen.seed >= 0 ? extension_settings.comfyui_gen.seed : undefined,
        }),
    });

    if (result.ok) {
        const data = await result.json();
        return { format: data?.format, data: data?.image };
    } else {
        const text = await result.text();
        throw new Error(text);
    }
}

/**
 * Generates an "extras" image using a provided prompt and other settings.
 *
 * @param {string} prompt - The main instruction used to guide the image generation.
 * @param {string} negativePrompt - The instruction used to restrict the image generation.
 * @param {AbortSignal} signal - An AbortSignal object that can be used to cancel the request.
 * @returns {Promise<{format: string, data: string}>} - A promise that resolves when the image generation and processing are complete.
 */
async function generateExtrasImage(prompt, negativePrompt, signal) {
    const url = new URL(getApiUrl());
    url.pathname = '/api/image';
    const result = await doExtrasFetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        signal: signal,
        body: JSON.stringify({
            prompt: prompt,
            sampler: extension_settings.comfyui_gen.sampler,
            steps: extension_settings.comfyui_gen.steps,
            scale: extension_settings.comfyui_gen.scale,
            width: extension_settings.comfyui_gen.width,
            height: extension_settings.comfyui_gen.height,
            negative_prompt: negativePrompt,
            restore_faces: !!extension_settings.comfyui_gen.restore_faces,
            enable_hr: !!extension_settings.comfyui_gen.enable_hr,
            karras: !!extension_settings.comfyui_gen.horde_karras,
            hr_upscaler: extension_settings.comfyui_gen.hr_upscaler,
            hr_scale: extension_settings.comfyui_gen.hr_scale,
            denoising_strength: extension_settings.comfyui_gen.denoising_strength,
            hr_second_pass_steps: extension_settings.comfyui_gen.hr_second_pass_steps,
            seed: extension_settings.comfyui_gen.seed >= 0 ? extension_settings.comfyui_gen.seed : undefined,
        }),
    });

    if (result.ok) {
        const data = await result.json();
        return { format: 'jpg', data: data.image };
    } else {
        const text = await result.text();
        throw new Error(text);
    }
}

/**
 * Gets an aspect ratio for Stability that is the closest to the given width and height.
 * @param {number} width Target width
 * @param {number} height Target height
 * @param {'google'|'stability'|'zai'|'xai'} source Source of the request, used to determine aspect ratio
 * @returns {string} Closest aspect ratio as a string
 */
function getClosestAspectRatio(width, height, source) {
    function getAspectRatios() {
        switch (source) {
            case 'stability':
                return {
                    '16:9': 16 / 9,
                    '1:1': 1,
                    '21:9': 21 / 9,
                    '2:3': 2 / 3,
                    '3:2': 3 / 2,
                    '4:5': 4 / 5,
                    '5:4': 5 / 4,
                    '9:16': 9 / 16,
                    '9:21': 9 / 21,
                };
            case 'google':
                return {
                    '1:1': 1,
                    '16:9': 16 / 9,
                    '9:16': 9 / 16,
                    '4:3': 4 / 3,
                    '3:4': 3 / 4,
                };
            case 'zai':
                return {
                    '1:1': 1,
                    '16:9': 16 / 9,
                    '9:16': 9 / 16,
                };
            case 'xai':
                return {
                    '1:1': 1,
                    '3:4': 3 / 4,
                    '4:3': 4 / 3,
                    '9:16': 9 / 16,
                    '16:9': 16 / 9,
                    '2:3': 2 / 3,
                    '3:2': 3 / 2,
                    '9:19.5': 9 / 19.5,
                    '19.5:9': 19.5 / 9,
                    '9:20': 9 / 20,
                    '20:9': 20 / 9,
                    '1:2': 1 / 2,
                    '2:1': 2 / 1,
                };
            default:
                console.warn(`Unknown source "${source}" for aspect ratio calculation.`);
                return null;
        }
    }

    const aspectRatios = getAspectRatios() || { '1:1': 1 };

    const aspectRatio = width / height;

    let closestAspectRatio = Object.keys(aspectRatios)[0];
    let minDiff = Math.abs(aspectRatio - aspectRatios[closestAspectRatio]);

    for (const key in aspectRatios) {
        const diff = Math.abs(aspectRatio - aspectRatios[key]);
        if (diff < minDiff) {
            minDiff = diff;
            closestAspectRatio = key;
        }
    }

    return closestAspectRatio;
}

/**
 * Get closest size for Electron Hub
 * @param {number} width - The width of the image
 * @param {number} height - The height of the image
 * @param {string[]} sizes - Available sizes
 * @returns {Promise<string>} - The closest size
 */
async function getClosestSize(width, height, sizes = []) {
    const sizesData = [];

    if (Array.isArray(sizes) && sizes.length > 0) {
        sizesData.push(...sizes);
    } else if (extension_settings.comfyui_gen.source === sources.electronhub) {
        const response = await fetch('/api/sd/electronhub/sizes', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify({
                model: extension_settings.comfyui_gen.model,
            }),
        });
        if (!response.ok) {
            const text = await response.text();
            throw new Error(text);
        }
        const result = await response.json();
        sizesData.push(...result.sizes);
    } else {
        return null;
    }

    const targetWidth = Number(width);
    const targetHeight = Number(height);

    if (isNaN(targetWidth) || isNaN(targetHeight)) {
        return null;
    }

    const targetAspect = targetWidth / targetHeight;
    const targetResolution = targetWidth * targetHeight;

    const closestSize = sizesData.reduce((closest, size) => {
        if (!size || typeof size !== 'string') {
            return closest;
        }
        const sizeParts = size.split('x');
        if (sizeParts.length !== 2) {
            return closest;
        }

        const sizeWidth = Number(sizeParts[0]);
        const sizeHeight = Number(sizeParts[1]);

        if (isNaN(sizeWidth) || isNaN(sizeHeight)) {
            return closest;
        }

        const aspectDiff = Math.abs((sizeWidth / sizeHeight) - targetAspect) / targetAspect;
        const resolutionDiff = Math.abs(sizeWidth * sizeHeight - targetResolution) / targetResolution;
        const diff = aspectDiff + resolutionDiff;

        return diff < closest.diff ? { size, diff } : closest;
    }, { size: null, diff: Infinity });

    const size = closestSize.size;
    return size;
}

/**
 * Generates an image using Stability AI.
 * @param {string} prompt - The main instruction used to guide the image generation.
 * @param {string} negativePrompt - The instruction used to restrict the image generation.
 * @param {AbortSignal} signal - An AbortSignal object that can be used to cancel the request.
 * @returns {Promise<{format: string, data: string}>} - A promise that resolves when the image generation and processing are complete.
 */
async function generateStabilityImage(prompt, negativePrompt, signal) {
    const IMAGE_FORMAT = 'png';
    const PROMPT_LIMIT = 10000;

    try {
        const response = await fetch('/api/sd/stability/generate', {
            method: 'POST',
            headers: getRequestHeaders(),
            signal: signal,
            body: JSON.stringify({
                model: extension_settings.comfyui_gen.model,
                payload: {
                    prompt: prompt.slice(0, PROMPT_LIMIT),
                    negative_prompt: negativePrompt.slice(0, PROMPT_LIMIT),
                    aspect_ratio: getClosestAspectRatio(extension_settings.comfyui_gen.width, extension_settings.comfyui_gen.height, 'stability'),
                    seed: extension_settings.comfyui_gen.seed >= 0 ? extension_settings.comfyui_gen.seed : undefined,
                    style_preset: extension_settings.comfyui_gen.stability_style_preset,
                    output_format: IMAGE_FORMAT,
                },
            }),
        });

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        const base64Image = await response.text();

        return {
            format: IMAGE_FORMAT,
            data: base64Image,
        };
    } catch (error) {
        console.error('Error generating image with Stability AI:', error);
        throw error;
    }
}

/**
 * Generates a "horde" image using the provided prompt and configuration settings.
 *
 * @param {string} prompt - The main instruction used to guide the image generation.
 * @param {string} negativePrompt - The instruction used to restrict the image generation.
 * @param {AbortSignal} signal - An AbortSignal object that can be used to cancel the request.
 * @returns {Promise<{format: string, data: string}>} - A promise that resolves when the image generation and processing are complete.
 */
async function generateHordeImage(prompt, negativePrompt, signal) {
    const result = await fetch('/api/horde/generate-image', {
        method: 'POST',
        headers: getRequestHeaders(),
        signal: signal,
        body: JSON.stringify({
            prompt: prompt,
            sampler: extension_settings.comfyui_gen.sampler,
            steps: extension_settings.comfyui_gen.steps,
            scale: extension_settings.comfyui_gen.scale,
            width: extension_settings.comfyui_gen.width,
            height: extension_settings.comfyui_gen.height,
            negative_prompt: negativePrompt,
            model: extension_settings.comfyui_gen.model,
            nsfw: extension_settings.comfyui_gen.horde_nsfw,
            restore_faces: !!extension_settings.comfyui_gen.restore_faces,
            enable_hr: !!extension_settings.comfyui_gen.enable_hr,
            sanitize: !!extension_settings.comfyui_gen.horde_sanitize,
            clip_skip: extension_settings.comfyui_gen.clip_skip,
            seed: extension_settings.comfyui_gen.seed >= 0 ? extension_settings.comfyui_gen.seed : undefined,
        }),
    });

    if (result.ok) {
        const data = await result.text();
        return { format: 'webp', data: data };
    } else {
        const text = await result.text();
        throw new Error(text);
    }
}

/**
 * Generates an image in SD WebUI API using the provided prompt and configuration settings.
 *
 * @param {string} prompt - The main instruction used to guide the image generation.
 * @param {string} negativePrompt - The instruction used to restrict the image generation.
 * @param {AbortSignal} signal - An AbortSignal object that can be used to cancel the request.
 * @returns {Promise<{format: string, data: string}>} - A promise that resolves when the image generation and processing are complete.
 */
async function generateAutoImage(prompt, negativePrompt, signal) {
    const isValidVae = extension_settings.comfyui_gen.vae && !['N/A', placeholderVae].includes(extension_settings.comfyui_gen.vae);
    let payload = {
        ...getSdRequestBody(),
        prompt: prompt,
        negative_prompt: negativePrompt,
        sampler_name: extension_settings.comfyui_gen.sampler,
        scheduler: extension_settings.comfyui_gen.scheduler,
        steps: extension_settings.comfyui_gen.steps,
        cfg_scale: extension_settings.comfyui_gen.scale,
        width: extension_settings.comfyui_gen.width,
        height: extension_settings.comfyui_gen.height,
        restore_faces: !!extension_settings.comfyui_gen.restore_faces,
        enable_hr: !!extension_settings.comfyui_gen.enable_hr,
        hr_upscaler: extension_settings.comfyui_gen.hr_upscaler,
        hr_scale: extension_settings.comfyui_gen.hr_scale,
        hr_additional_modules: [],
        denoising_strength: extension_settings.comfyui_gen.denoising_strength,
        hr_second_pass_steps: extension_settings.comfyui_gen.hr_second_pass_steps,
        seed: extension_settings.comfyui_gen.seed >= 0 ? extension_settings.comfyui_gen.seed : undefined,
        override_settings: {
            CLIP_stop_at_last_layers: extension_settings.comfyui_gen.clip_skip,
            sd_vae: isValidVae ? extension_settings.comfyui_gen.vae : undefined,
            forge_additional_modules: isValidVae ? [extension_settings.comfyui_gen.vae] : undefined, // For SD Forge
        },
        override_settings_restore_afterwards: true,
        clip_skip: extension_settings.comfyui_gen.clip_skip, // For SD.Next
        save_images: true,
        send_images: true,
        do_not_save_grid: false,
        do_not_save_samples: false,
    };

    // Conditionally add the ADetailer if adetailer_face is enabled
    if (extension_settings.comfyui_gen.adetailer_face) {
        payload = deepMerge(payload, {
            alwayson_scripts: {
                ADetailer: {
                    args: [
                        true, // ad_enable
                        true, // skip_img2img
                        {
                            'ad_model': 'face_yolov8n.pt',
                        },
                    ],
                },
            },
        });
    }

    // Make the fetch call with the payload
    const result = await fetch('/api/sd/generate', {
        method: 'POST',
        headers: getRequestHeaders(),
        signal: signal,
        body: JSON.stringify(payload),
    });

    if (result.ok) {
        const data = await result.json();
        return { format: 'png', data: data.images[0] };
    } else {
        const text = await result.text();
        throw new Error(text);
    }
}

/**
 * Generates an image using stable-diffusion.cpp server API.
 *
 * @param {string} prompt - The main instruction used to guide the image generation.
 * @param {string} negativePrompt - The instruction used to restrict the image generation.
 * @param {AbortSignal} signal - An AbortSignal object that can be used to cancel the request.
 * @returns {Promise<{format: string, data: string}>} - A promise that resolves when the image generation and processing are complete.
 */
async function generateSdcppImage(prompt, negativePrompt, signal) {
    const payload = {
        url: extension_settings.comfyui_gen.sdcpp_url,
        model: extension_settings.comfyui_gen.model || undefined,
        prompt: prompt,
        negative_prompt: negativePrompt,
        steps: extension_settings.comfyui_gen.steps,
        cfg_scale: extension_settings.comfyui_gen.scale,
        width: extension_settings.comfyui_gen.width,
        height: extension_settings.comfyui_gen.height,
        batch_size: 1,
        seed: extension_settings.comfyui_gen.seed >= 0 ? extension_settings.comfyui_gen.seed : undefined,
    };

    if (extension_settings.comfyui_gen.sampler && extension_settings.comfyui_gen.sampler !== 'N/A') {
        payload.sampler_name = extension_settings.comfyui_gen.sampler;
    }

    if (extension_settings.comfyui_gen.scheduler && extension_settings.comfyui_gen.scheduler !== 'N/A') {
        payload.scheduler = extension_settings.comfyui_gen.scheduler;
    }

    if (Number.isFinite(extension_settings.comfyui_gen.clip_skip)) {
        payload.clip_skip = extension_settings.comfyui_gen.clip_skip;
    }

    const result = await fetch('/api/sd/sdcpp/generate', {
        method: 'POST',
        headers: getRequestHeaders(),
        signal: signal,
        body: JSON.stringify(payload),
    });

    if (result.ok) {
        const data = await result.json();
        return { format: 'png', data: data.images?.[0] };
    } else {
        const text = await result.text();
        throw new Error(text);
    }
}

/**
 * Generates an image in Drawthings API using the provided prompt and configuration settings.
 *
 * @param {string} prompt - The main instruction used to guide the image generation.
 * @param {string} negativePrompt - The instruction used to restrict the image generation.
 * @param {AbortSignal} signal - An AbortSignal object that can be used to cancel the request.
 * @returns {Promise<{format: string, data: string}>} - A promise that resolves when the image generation and processing are complete.
 */
async function generateDrawthingsImage(prompt, negativePrompt, signal) {
    const result = await fetch('/api/sd/drawthings/generate', {
        method: 'POST',
        headers: getRequestHeaders(),
        signal: signal,
        body: JSON.stringify({
            ...getSdRequestBody(),
            prompt: prompt,
            negative_prompt: negativePrompt,
            sampler_name: extension_settings.comfyui_gen.sampler,
            steps: extension_settings.comfyui_gen.steps,
            cfg_scale: extension_settings.comfyui_gen.scale,
            width: extension_settings.comfyui_gen.width,
            height: extension_settings.comfyui_gen.height,
            restore_faces: !!extension_settings.comfyui_gen.restore_faces,
            enable_hr: !!extension_settings.comfyui_gen.enable_hr,
            denoising_strength: extension_settings.comfyui_gen.denoising_strength,
            clip_skip: extension_settings.comfyui_gen.clip_skip,
            upscaler_scale: extension_settings.comfyui_gen.hr_scale,
            seed: extension_settings.comfyui_gen.seed >= 0 ? extension_settings.comfyui_gen.seed : undefined,
            // TODO: advanced API parameters: hr, upscaler
        }),
    });

    if (result.ok) {
        const data = await result.json();
        return { format: 'png', data: data.images[0] };
    } else {
        const text = await result.text();
        throw new Error(text);
    }
}

/**
 * Generates an image in NovelAI API using the provided prompt and configuration settings.
 *
 * @param {string} prompt - The main instruction used to guide the image generation.
 * @param {string} negativePrompt - The instruction used to restrict the image generation.
 * @param {AbortSignal} signal - An AbortSignal object that can be used to cancel the request.
 * @returns {Promise<{format: string, data: string}>} - A promise that resolves when the image generation and processing are complete.
 */
async function generateNovelImage(prompt, negativePrompt, signal) {
    const { steps, width, height, sm, sm_dyn } = getNovelParams();

    const result = await fetch('/api/novelai/generate-image', {
        method: 'POST',
        headers: getRequestHeaders(),
        signal: signal,
        body: JSON.stringify({
            prompt: prompt,
            model: extension_settings.comfyui_gen.model,
            sampler: extension_settings.comfyui_gen.sampler,
            scheduler: extension_settings.comfyui_gen.scheduler,
            steps: steps,
            scale: extension_settings.comfyui_gen.scale,
            width: width,
            height: height,
            negative_prompt: negativePrompt,
            upscale_ratio: extension_settings.comfyui_gen.hr_scale,
            decrisper: extension_settings.comfyui_gen.novel_decrisper,
            variety_boost: extension_settings.comfyui_gen.novel_variety_boost,
            sm: sm,
            sm_dyn: sm_dyn,
            seed: extension_settings.comfyui_gen.seed >= 0 ? extension_settings.comfyui_gen.seed : undefined,
        }),
    });

    if (result.ok) {
        const data = await result.text();
        return { format: 'png', data: data };
    } else {
        const text = await result.text();
        throw new Error(text);
    }
}

/**
 * Adjusts extension parameters for NovelAI. Applies Anlas guard if needed.
 * @returns {{steps: number, width: number, height: number, sm: boolean, sm_dyn: boolean}} - A tuple of parameters for NovelAI API.
 */
function getNovelParams() {
    let steps = Math.min(extension_settings.comfyui_gen.steps, 50);
    let width = extension_settings.comfyui_gen.width;
    let height = extension_settings.comfyui_gen.height;
    let sm = extension_settings.comfyui_gen.novel_sm;
    let sm_dyn = extension_settings.comfyui_gen.novel_sm_dyn;

    // If a source was never changed after the scheduler setting was added, we need to set it to 'karras' for compatibility.
    const schedulers = loadNovelSchedulers();
    if (!schedulers.includes(extension_settings.comfyui_gen.scheduler)) {
        extension_settings.comfyui_gen.scheduler = 'karras';
    }

    if (extension_settings.comfyui_gen.sampler === 'ddim' ||
        ['nai-diffusion-4-curated-preview', 'nai-diffusion-4-full'].includes(extension_settings.comfyui_gen.model)) {
        sm = false;
        sm_dyn = false;
    }

    // Don't apply Anlas guard if it's disabled.
    if (!extension_settings.comfyui_gen.novel_anlas_guard) {
        return { steps, width, height, sm, sm_dyn };
    }

    const MAX_STEPS = 28;
    const MAX_PIXELS = 1024 * 1024;

    if (width * height > MAX_PIXELS) {
        const ratio = Math.sqrt(MAX_PIXELS / (width * height));

        // Calculate new width and height while maintaining aspect ratio.
        let newWidth = Math.round(width * ratio);
        let newHeight = Math.round(height * ratio);

        // Ensure new dimensions are multiples of 64. If not, reduce accordingly.
        if (newWidth % 64 !== 0) {
            newWidth = newWidth - newWidth % 64;
        }

        if (newHeight % 64 !== 0) {
            newHeight = newHeight - newHeight % 64;
        }

        // If total pixel count after rounding still exceeds MAX_PIXELS, decrease dimension size by 64 accordingly.
        while (newWidth * newHeight > MAX_PIXELS) {
            if (newWidth > newHeight) {
                newWidth -= 64;
            } else {
                newHeight -= 64;
            }
        }

        console.log(`Anlas Guard: Image size (${width}x${height}) > ${MAX_PIXELS}, reducing size to ${newWidth}x${newHeight}`);
        width = newWidth;
        height = newHeight;
    }

    if (steps > MAX_STEPS) {
        console.log(`Anlas Guard: Steps (${steps}) > ${MAX_STEPS}, reducing steps to ${MAX_STEPS}`);
        steps = MAX_STEPS;
    }

    return { steps, width, height, sm, sm_dyn };
}

/**
 * Generates an image in OpenAI API using the provided prompt and configuration settings.
 * @param {string} prompt - The main instruction used to guide the image generation.
 * @param {AbortSignal} signal - An AbortSignal object that can be used to cancel the request.
 * @returns {Promise<{format: string, data: string}>} - A promise that resolves when the image generation and processing are complete.
 */
async function generateOpenAiImage(prompt, signal) {
    const dalle2PromptLimit = 1000;
    const dalle3PromptLimit = 4000;
    const gptImgPromptLimit = 32000;

    const isDalle2 = /dall-e-2/.test(extension_settings.comfyui_gen.model);
    const isDalle3 = /dall-e-3/.test(extension_settings.comfyui_gen.model);
    const isGptImg = /gpt-image-(1|2|latest)/.test(extension_settings.comfyui_gen.model);
    const isSora2 = /sora-2/.test(extension_settings.comfyui_gen.model);

    if (isDalle2 && prompt.length > dalle2PromptLimit) {
        prompt = prompt.substring(0, dalle2PromptLimit);
    }

    if (isDalle3 && prompt.length > dalle3PromptLimit) {
        prompt = prompt.substring(0, dalle3PromptLimit);
    }

    if (isGptImg && prompt.length > gptImgPromptLimit) {
        prompt = prompt.substring(0, gptImgPromptLimit);
    }

    let width = 1024;
    let height = 1024;
    let aspectRatio = extension_settings.comfyui_gen.width / extension_settings.comfyui_gen.height;

    if (isDalle3 && aspectRatio < 1) {
        height = 1792;
    }

    if (isDalle3 && aspectRatio > 1) {
        width = 1792;
    }

    if (isGptImg && aspectRatio < 1) {
        height = 1536;
    }

    if (isGptImg && aspectRatio > 1) {
        width = 1536;
    }

    if (isDalle2 && (extension_settings.comfyui_gen.width <= 512 && extension_settings.comfyui_gen.height <= 512)) {
        width = 512;
        height = 512;
    }

    if (isSora2) {
        width = aspectRatio >= 1 ? 1280 : 720;
        height = aspectRatio >= 1 ? 720 : 1280;

        const videoResult = await fetch('/api/openai/generate-video', {
            method: 'POST',
            headers: getRequestHeaders(),
            signal: signal,
            body: JSON.stringify({
                prompt: prompt,
                model: extension_settings.comfyui_gen.model,
                size: `${width}x${height}`,
                seconds: extension_settings.comfyui_gen.openai_duration,
            }),
        });

        if (!videoResult.ok) {
            throw new Error(await videoResult.text());
        }

        const { format, data } = await videoResult.json();
        return { format, data };
    }

    const result = await fetch('/api/openai/generate-image', {
        method: 'POST',
        headers: getRequestHeaders(),
        signal: signal,
        body: JSON.stringify({
            prompt: prompt,
            model: extension_settings.comfyui_gen.model,
            size: `${width}x${height}`,
            n: 1,
            quality: isDalle3 ? extension_settings.comfyui_gen.openai_quality : (isGptImg ? extension_settings.comfyui_gen.openai_quality_gpt : undefined),
            style: isDalle3 ? extension_settings.comfyui_gen.openai_style : undefined,
            response_format: isDalle2 || isDalle3 ? 'b64_json' : undefined,
            moderation: isGptImg ? 'low' : undefined,
        }),
    });

    if (result.ok) {
        const data = await result.json();
        return { format: 'png', data: data?.data[0]?.b64_json };
    } else {
        const text = await result.text();
        throw new Error(text);
    }
}

/**
 * Universal image generation via AIMLAPI:
 * - Builds the right request body for any model (OpenAI vs SD/Flux/Recraft).
 * - Extracts the URL or base64 response.
 * - If it’s a URL, fetches the image and converts to base64.
 * - Returns { format: 'png', data: '<base64 string>' }, ready for saveBase64AsFile().
 */
async function generateAimlapiImage(prompt, signal) {
    const model = extension_settings.comfyui_gen.model.toLowerCase();
    const isSdLike =
        model.startsWith('flux/') ||
        model.startsWith('stable') ||
        model === 'recraft-v3' ||
        model === 'triposr';

    const body = { prompt, model };
    if (isSdLike) {
        body.steps = clamp(extension_settings.comfyui_gen.steps, 1, 50);
        body.guidance = clamp(extension_settings.comfyui_gen.scale, 1.5, 5);
        body.width = clamp(extension_settings.comfyui_gen.width, 256, 1440);
        body.height = clamp(extension_settings.comfyui_gen.height, 256, 1440);
        if (extension_settings.comfyui_gen.seed >= 0) body.seed = extension_settings.comfyui_gen.seed;
    } else {
        body.n = 1;
        body.size = `${extension_settings.comfyui_gen.width}x${extension_settings.comfyui_gen.height}`;
        body.quality = extension_settings.comfyui_gen.openai_quality;
        body.style = extension_settings.comfyui_gen.openai_style;
    }

    const res = await fetch('/api/sd/aimlapi/generate-image', {
        method: 'POST',
        headers: getRequestHeaders(),
        signal,
        body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(await res.text());

    const { format, data } = await res.json();
    return { format, data };
}

/**
 * Generates an image in local ComfyUI or serverless runpod using the provided prompt and configuration settings.
 *
 * @param {string} prompt - The main instruction used to guide the image generation.
 * @param {string} negativePrompt - The instruction used to restrict the image generation.
 * @param {AbortSignal} signal - An AbortSignal object that can be used to cancel the request.
 * @param {string} basePath - ST server endpoint for the service. '/api/sd/comfy' for local, '/api/sd/comfyrunpod' for serverless.
 * @param {string[]} placeholders - Array of substitutions to apply to the workflow.
 * @param {string} url - The url of the service to call. Passed to ST server.
 * @returns {Promise<{format: string, data: string}>} - A promise that resolves when the image generation and processing are complete.
 */
async function generateComfyImageCommon(prompt, negativePrompt, signal, basePath, placeholders, url, profile) {
    const workflowResponse = await fetch('/api/sd/comfy/workflow', {
        method: 'POST',
        headers: getRequestHeaders(),
        body: JSON.stringify({
            file_name: profile.comfy_workflow,
        }),
    });
    if (!workflowResponse.ok) {
        const text = await workflowResponse.text();
        toastr.error(`Failed to load workflow.\n\n${text}`);
    }
    let workflow = (await workflowResponse.json()).replaceAll('"%prompt%"', JSON.stringify(prompt));
    workflow = workflow.replaceAll('"%negative_prompt%"', JSON.stringify(negativePrompt));

    const seed = profile.seed >= 0 ? profile.seed : Math.round(Math.random() * Number.MAX_SAFE_INTEGER);
    workflow = workflow.replaceAll('"%seed%"', JSON.stringify(seed));

    const denoising_strength = profile.denoising_strength === undefined ? 1.0 : profile.denoising_strength;
    workflow = workflow.replaceAll('"%denoise%"', JSON.stringify(denoising_strength));

    const clip_skip = isNaN(profile.clip_skip) ? -1 : -profile.clip_skip;
    workflow = workflow.replaceAll('"%clip_skip%"', JSON.stringify(clip_skip));

    placeholders.forEach(ph => {
        if (profile[ph] !== undefined) {
            workflow = workflow.replaceAll(`"%${ph}%"`, JSON.stringify(profile[ph]));
        }
    });
    (profile.comfy_placeholders ?? []).forEach(ph => {
        workflow = workflow.replaceAll(`"%${ph.find}%"`, JSON.stringify(substituteParams(ph.replace)));
    });
    if (/%user_avatar%/gi.test(workflow)) {
        const response = await fetch(getUserAvatarUrl());
        if (response.ok) {
            const avatarBlob = await response.blob();
            const avatarBase64DataUrl = await getBase64Async(avatarBlob);
            const avatarBase64 = avatarBase64DataUrl.split(',')[1];
            workflow = workflow.replaceAll('"%user_avatar%"', JSON.stringify(avatarBase64));
        } else {
            workflow = workflow.replaceAll('"%user_avatar%"', JSON.stringify(PNG_PIXEL));
        }
    }
    const characterAvatarPlaceholders = new Map();
    for (const match of workflow.matchAll(/"%char_avatar(?:_(\d+))?%"/g)) {
        const memberNumber = match[1] ? Number(match[1]) : 1;
        if (Number.isSafeInteger(memberNumber) && memberNumber > 0) {
            const placeholder = match[0].slice(2, -2);
            characterAvatarPlaceholders.set(placeholder, memberNumber);
        }
    }
    const characterAvatars = await Promise.all(
        [...characterAvatarPlaceholders].map(async ([placeholder, memberNumber]) => {
            const avatarBase64 = await getGroupMemberAvatarBase64(memberNumber);
            return [placeholder, avatarBase64];
        }),
    );
    for (const [placeholder, avatarBase64] of characterAvatars) {
        workflow = workflow.replaceAll(`"%${placeholder}%"`, JSON.stringify(avatarBase64));
    }
    console.log(`{
        "prompt": ${workflow}
    }`);
    const promptResult = await fetch(`${basePath}/generate`, {
        method: 'POST',
        headers: getRequestHeaders(),
        signal: signal,
        body: JSON.stringify({
            url,
            prompt: `{
                "prompt": ${workflow}
            }`,
        }),
    });
    if (!promptResult.ok) {
        const text = await promptResult.text();
        throw new Error(text);
    }
    const { format, data } = await promptResult.json();
    return { format, data };
}

/**
 * Generates an image in ComfyUI using the provided prompt and configuration settings.
 *
 * @param {string} prompt - The main instruction used to guide the image generation.
 * @param {string} negativePrompt - The instruction used to restrict the image generation.
 * @param {AbortSignal} signal - An AbortSignal object that can be used to cancel the request.
 * @returns {Promise<{format: string, data: string}>} - A promise that resolves when the image generation and processing are complete.
 */
async function generateComfyImage(prompt, negativePrompt, signal, profile = getActiveGenerationProfile()) {
    const placeholders = [
        'model',
        'vae',
        'sampler',
        'scheduler',
        'steps',
        'scale',
        'width',
        'height',
        'duration',
    ];
    return generateComfyImageCommon(prompt, negativePrompt, signal, '/api/sd/comfy', placeholders, extension_settings.comfyui_gen.comfy_url, profile);
}

/**
 * Generates an image using ComfyUI through serverless runpod endpoint using the provided prompt and configuration settings.
 *
 * @param {string} prompt - The main instruction used to guide the image generation.
 * @param {string} negativePrompt - The instruction used to restrict the image generation.
 * @param {AbortSignal} signal - An AbortSignal object that can be used to cancel the request.
 * @returns {Promise<{format: string, data: string}>} - A promise that resolves when the image generation and processing are complete.
 */
async function generateComfyRunPodImage(prompt, negativePrompt, signal, profile = getActiveGenerationProfile()) {
    const placeholders = [
        'steps',
        'scale',
        'width',
        'height',
        'duration',
    ];

    return generateComfyImageCommon(prompt, negativePrompt, signal, '/api/sd/comfyrunpod', placeholders, extension_settings.comfyui_gen.comfy_runpod_url, profile);
}

/**
 * Generates an image in Hugging Face Inference API using the provided prompt and configuration settings (model selected).
 * @param {string} prompt - The main instruction used to guide the image generation.
 * @param {AbortSignal} signal - An AbortSignal object that can be used to cancel the request.
 * @returns {Promise<{format: string, data: string}>} - A promise that resolves when the image generation and processing are complete.
 */
async function generateHuggingFaceImage(prompt, signal) {
    const result = await fetch('/api/sd/huggingface/generate', {
        method: 'POST',
        headers: getRequestHeaders(),
        signal: signal,
        body: JSON.stringify({
            model: extension_settings.comfyui_gen.huggingface_model_id,
            prompt: prompt,
        }),
    });

    if (result.ok) {
        const data = await result.json();
        return { format: 'jpg', data: data.image };
    } else {
        const text = await result.text();
        throw new Error(text);
    }
}

/**
 * Generates an image using the Chutes API.
 * @param {string} prompt - The main instruction used to guide the image generation.
 * @param {string} negativePrompt - The instruction used to restrict the image generation.
 * @param {AbortSignal} signal - An AbortSignal object that can be used to cancel the request.
 * @returns {Promise<{format: string, data: string}>} - A promise that resolves when the image generation and processing are complete.
 */
async function generateChutesImage(prompt, negativePrompt, signal) {
    const result = await fetch('/api/sd/chutes/generate', {
        method: 'POST',
        headers: getRequestHeaders(),
        signal: signal,
        body: JSON.stringify({
            model: extension_settings.comfyui_gen.model,
            prompt: prompt,
            negative_prompt: negativePrompt,
            width: extension_settings.comfyui_gen.width,
            height: extension_settings.comfyui_gen.height,
            steps: extension_settings.comfyui_gen.steps,
            guidance_scale: extension_settings.comfyui_gen.scale,
        }),
    });

    if (result.ok) {
        const data = await result.json();
        return { format: 'jpg', data: data.image };
    } else {
        const text = await result.text();
        throw new Error(text);
    }
}

/**
 * Generates an image using the Electron Hub API.
 * @param {string} prompt - The main instruction used to guide the image generation.
 * @param {AbortSignal} signal - An AbortSignal object that can be used to cancel the request.
 * @returns {Promise<{format: string, data: string}>} - A promise that resolves when the image generation and processing are complete.
 */
async function generateElectronHubImage(prompt, signal) {
    const size = await getClosestSize(extension_settings.comfyui_gen.width, extension_settings.comfyui_gen.height);

    const result = await fetch('/api/sd/electronhub/generate', {
        method: 'POST',
        headers: getRequestHeaders(),
        signal: signal,
        body: JSON.stringify({
            model: extension_settings.comfyui_gen.model,
            prompt: prompt,
            size: size,
            quality: String(extension_settings.comfyui_gen.electronhub_quality || '').trim() || undefined,
        }),
    });

    if (result.ok) {
        const data = await result.json();
        return { format: 'jpg', data: data.image };
    } else {
        const text = await result.text();
        throw new Error(text);
    }
}

/**
 * Generates an image using the NanoGPT API.
 * @param {string} prompt - The main instruction used to guide the image generation.
 * @param {string} negativePrompt - The instruction used to restrict the image generation.
 * @param {AbortSignal} signal - An AbortSignal object that can be used to cancel the request.
 * @returns {Promise<{format: string, data: string}>} - A promise that resolves when the image generation and processing are complete.
 */
async function generateNanoGPTImage(prompt, negativePrompt, signal) {
    const result = await fetch('/api/sd/nanogpt/generate', {
        method: 'POST',
        headers: getRequestHeaders(),
        signal: signal,
        body: JSON.stringify({
            model: extension_settings.comfyui_gen.model,
            prompt: prompt,
            negative_prompt: negativePrompt,
            num_steps: parseInt(extension_settings.comfyui_gen.steps),
            scale: parseFloat(extension_settings.comfyui_gen.scale),
            width: parseInt(extension_settings.comfyui_gen.width),
            height: parseInt(extension_settings.comfyui_gen.height),
            resolution: `${extension_settings.comfyui_gen.width}x${extension_settings.comfyui_gen.height}`,
            showExplicitContent: true,
            nImages: 1,
        }),
    });

    if (result.ok) {
        const data = await result.json();
        return { format: 'jpg', data: data.image };
    } else {
        const text = await result.text();
        throw new Error(text);
    }
}

/**
 * Generates an image using the BFL API.
 * @param {string} prompt - The main instruction used to guide the image generation.
 * @param {AbortSignal} signal - An AbortSignal object that can be used to cancel the request.
 * @returns {Promise<{format: string, data: string}>} - A promise that resolves when the image generation and processing are complete.
 */
async function generateBflImage(prompt, signal) {
    const result = await fetch('/api/sd/bfl/generate', {
        method: 'POST',
        headers: getRequestHeaders(),
        signal: signal,
        body: JSON.stringify({
            prompt: prompt,
            model: extension_settings.comfyui_gen.model,
            steps: clamp(extension_settings.comfyui_gen.steps, 1, 50),
            guidance: clamp(extension_settings.comfyui_gen.scale, 1.5, 5),
            width: clamp(extension_settings.comfyui_gen.width, 256, 1440),
            height: clamp(extension_settings.comfyui_gen.height, 256, 1440),
            prompt_upsampling: !!extension_settings.comfyui_gen.bfl_upsampling,
            seed: extension_settings.comfyui_gen.seed >= 0 ? extension_settings.comfyui_gen.seed : undefined,
        }),
    });

    if (result.ok) {
        const data = await result.json();
        return { format: 'jpg', data: data.image };
    } else {
        const text = await result.text();
        throw new Error(text);
    }
}

/**
 * Generates an image using the xAI API.
 * @param {string} prompt The main instruction used to guide the image generation.
 * @param {string} _negativePrompt Negative prompt is not used in this API
 * @param {AbortSignal} signal An AbortSignal object that can be used to cancel the request.
 * @returns {Promise<{format: string, data: string}>} A promise that resolves when the image generation and processing are complete.
 */
async function generateXAIImage(prompt, _negativePrompt, signal) {
    let aspectRatio;
    let resolution;

    if (/grok-imagine/.test(extension_settings.comfyui_gen.model)) {
        const resolutionThreshold = 1296 * 864;
        const use2kResolution = (extension_settings.comfyui_gen.width * extension_settings.comfyui_gen.height) > resolutionThreshold;
        aspectRatio = getClosestAspectRatio(extension_settings.comfyui_gen.width, extension_settings.comfyui_gen.height, 'xai');
        resolution = use2kResolution ? '2k' : '1k';
    }

    const result = await fetch('/api/sd/xai/generate', {
        method: 'POST',
        headers: getRequestHeaders(),
        signal: signal,
        body: JSON.stringify({
            prompt: prompt,
            model: extension_settings.comfyui_gen.model,
            aspect_ratio: aspectRatio,
            resolution: resolution,
        }),
    });

    if (result.ok) {
        const data = await result.json();
        return { format: data.format, data: data.image };
    } else {
        const text = await result.text();
        throw new Error(text);
    }
}

/**
 * Generates an image using the FAL.AI API.
 * @param {string} prompt - The main instruction used to guide the image generation.
 * @param {string} negativePrompt - The negative prompt used to guide the image generation.
 * @param {AbortSignal} signal - An AbortSignal object that can be used to cancel the request.
 * @returns {Promise<{format: string, data: string}>} - A promise that resolves when the image generation and processing are complete.
 */
async function generateFalaiImage(prompt, negativePrompt, signal) {
    const result = await fetch('/api/sd/falai/generate', {
        method: 'POST',
        headers: getRequestHeaders(),
        signal: signal,
        body: JSON.stringify({
            prompt: prompt,
            negative_prompt: negativePrompt,
            model: extension_settings.comfyui_gen.model,
            steps: clamp(extension_settings.comfyui_gen.steps, 1, 50),
            guidance: clamp(extension_settings.comfyui_gen.scale, 1.5, 5),
            width: clamp(extension_settings.comfyui_gen.width, 256, 1440),
            height: clamp(extension_settings.comfyui_gen.height, 256, 1440),
            seed: extension_settings.comfyui_gen.seed >= 0 ? extension_settings.comfyui_gen.seed : undefined,
        }),
    });

    if (result.ok) {
        const data = await result.json();
        return { format: 'jpg', data: data.image };
    } else {
        const text = await result.text();
        throw new Error(text);
    }
}

/**
 * Generates an image using the Google Vertex AI API.
 * @param {string} prompt The main instruction used to guide the image generation.
 * @param {string} negativePrompt The instruction used to restrict the image generation.
 * @param {AbortSignal} signal An AbortSignal object that can be used to cancel the request.
 * @returns {Promise<{format: string, data: string}>} A promise that resolves when the image generation and processing are complete.
 */
async function generateGoogleImage(prompt, negativePrompt, signal) {
    const isVeo = /^veo-/.test(extension_settings.comfyui_gen.model);

    if (isVeo) {
        const aspectRatio = extension_settings.comfyui_gen.width / extension_settings.comfyui_gen.height;
        const maxPromptLength = 3000; // 1024 tokens approx.
        const videoResult = await fetch('/api/google/generate-video', {
            method: 'POST',
            headers: getRequestHeaders(),
            signal: signal,
            body: JSON.stringify({
                prompt: prompt.slice(0, maxPromptLength),
                aspect_ratio: aspectRatio >= 1 ? '16:9' : '9:16',
                seconds: extension_settings.comfyui_gen.google_duration,
                negative_prompt: negativePrompt,
                model: extension_settings.comfyui_gen.model,
                api: extension_settings.comfyui_gen.google_api || 'makersuite',
                seed: extension_settings.comfyui_gen.seed >= 0 ? extension_settings.comfyui_gen.seed : undefined,
                vertexai_auth_mode: oai_settings.vertexai_auth_mode,
                vertexai_region: oai_settings.vertexai_region,
                vertexai_express_project_id: oai_settings.vertexai_express_project_id,
            }),
        });

        if (!videoResult.ok) {
            const text = await videoResult.text();
            throw new Error(text);
        }

        const data = await videoResult.json();
        return { format: 'mp4', data: data.video };
    }

    const result = await fetch('/api/google/generate-image', {
        method: 'POST',
        headers: getRequestHeaders(),
        signal: signal,
        body: JSON.stringify({
            prompt: prompt,
            aspect_ratio: getClosestAspectRatio(extension_settings.comfyui_gen.width, extension_settings.comfyui_gen.height, 'google'),
            negative_prompt: negativePrompt,
            model: extension_settings.comfyui_gen.model,
            enhance: extension_settings.comfyui_gen.google_enhance,
            api: extension_settings.comfyui_gen.google_api || 'makersuite',
            seed: extension_settings.comfyui_gen.seed >= 0 ? extension_settings.comfyui_gen.seed : undefined,
            vertexai_auth_mode: oai_settings.vertexai_auth_mode,
            vertexai_region: oai_settings.vertexai_region,
            vertexai_express_project_id: oai_settings.vertexai_express_project_id,
        }),
    });

    if (result.ok) {
        const data = await result.json();
        return { format: 'jpg', data: data.image };
    } else {
        const text = await result.text();
        throw new Error(text);
    }
}

/**
 * Generates an image using the Z.AI API.
 * @param {string} prompt The main instruction used to guide the image generation.
 * @param {AbortSignal} signal An AbortSignal object that can be used to cancel the request.
 * @returns {Promise<{format: string, data: string}>} A promise that resolves when the image generation and processing are complete.
 */
async function generateZaiImage(prompt, signal) {
    // Video generation models (CogVideoX, Viduq1)
    if (/(cogvideox|vidu)/.test(extension_settings.comfyui_gen.model)) {
        const videoParams = {};
        if (/cogvideox/.test(extension_settings.comfyui_gen.model)) {
            const cogVideoSizes = ['1280x720', '720x1280', '1024x1024', '1080x1920', '2048x1080', '3840x2160'];
            videoParams.quality = extension_settings.comfyui_gen.openai_quality === 'hd' ? 'quality' : 'speed';
            videoParams.size = await getClosestSize(extension_settings.comfyui_gen.width, extension_settings.comfyui_gen.height, cogVideoSizes);
        }
        if (/vidu/.test(extension_settings.comfyui_gen.model)) {
            videoParams.aspect_ratio = getClosestAspectRatio(extension_settings.comfyui_gen.width, extension_settings.comfyui_gen.height, 'zai');
        }

        const videoResult = await fetch('/api/sd/zai/generate-video', {
            method: 'POST',
            headers: getRequestHeaders(),
            signal: signal,
            body: JSON.stringify({
                prompt: prompt,
                model: extension_settings.comfyui_gen.model,
                ...videoParams,
            }),
        });

        if (videoResult.ok) {
            const data = await videoResult.json();
            return { format: data.format, data: data.video };
        }

        const text = await videoResult.text();
        throw new Error(text);
    } else {
        // Image generation models (GLM-Image, CogView)
        // GLM-Image requires multiples of 32, CogView requires multiples of 16
        const isGlmImage = /glm-image/.test(extension_settings.comfyui_gen.model);
        const multiple = isGlmImage ? 32 : 16;

        // Round width and height to nearest multiple and clamp to 512-2048 range
        let width = clamp(Math.round(extension_settings.comfyui_gen.width / multiple) * multiple, 512, 2048);
        let height = clamp(Math.round(extension_settings.comfyui_gen.height / multiple) * multiple, 512, 2048);

        // CogView has a 2^21px pixel count limit, GLM-Image does not
        if (!isGlmImage) {
            while ((width * height) > Math.pow(2, 21)) {
                if (width >= height) {
                    width -= multiple;
                } else {
                    height -= multiple;
                }
            }
        }

        const result = await fetch('/api/sd/zai/generate', {
            method: 'POST',
            headers: getRequestHeaders(),
            signal: signal,
            body: JSON.stringify({
                prompt: prompt,
                model: extension_settings.comfyui_gen.model,
                quality: extension_settings.comfyui_gen.openai_quality,
                size: `${width}x${height}`,
            }),
        });

        if (result.ok) {
            const data = await result.json();
            return { format: data.format, data: data.image };
        }

        const text = await result.text();
        throw new Error(text);
    }
}

/**
 * Generates an image using the OpenRouter API.
 * @param {string} prompt The main instruction used to guide the image generation.
 * @param {AbortSignal} signal An AbortSignal object that can be used to cancel the request.
 * @returns {Promise<{format: string, data: string}>}
 */
async function generateOpenRouterImage(prompt, signal) {
    const result = await fetch('/api/openrouter/image/generate', {
        method: 'POST',
        headers: getRequestHeaders(),
        signal: signal,
        body: JSON.stringify({
            model: extension_settings.comfyui_gen.model,
            prompt: prompt,
            aspect_ratio: getClosestAspectRatio(extension_settings.comfyui_gen.width, extension_settings.comfyui_gen.height, 'stability'),
        }),
    });

    if (result.ok) {
        const data = await result.json();
        return { format: 'jpg', data: data.image };
    }

    const text = await result.text();
    throw new Error(text);
}

async function generateWorkersAIImage(prompt, negativePrompt, signal) {
    const result = await fetch('/api/sd/workersai/generate', {
        method: 'POST',
        headers: getRequestHeaders(),
        signal: signal,
        body: JSON.stringify({
            prompt: prompt,
            negative_prompt: negativePrompt,
            model: extension_settings.comfyui_gen.model,
            width: extension_settings.comfyui_gen.width,
            height: extension_settings.comfyui_gen.height,
            steps: extension_settings.comfyui_gen.steps,
            scale: extension_settings.comfyui_gen.scale,
            seed: extension_settings.comfyui_gen.seed >= 0 ? extension_settings.comfyui_gen.seed : undefined,
            account_id: oai_settings.workers_ai_account_id,
        }),
    });

    if (result.ok) {
        const data = await result.json();
        return { format: data?.format, data: data?.image };
    } else {
        const text = await result.text();
        throw new Error(text);
    }
}

async function onComfyOpenWorkflowEditorClick() {
    const profile = getActiveGenerationProfile();
    let workflow = await (await fetch('/api/sd/comfy/workflow', {
        method: 'POST',
        headers: getRequestHeaders(),
        body: JSON.stringify({
            file_name: profile.comfy_workflow,
        }),
    })).json();
    const editorHtml = $(await $.get('scripts/extensions/third-party/comfyui-gen/comfyWorkflowEditor.html'));
    const saveValue = (/** @type {Popup} */ _popup) => {
        workflow = $('#comfyui_gen_comfy_workflow_editor_workflow').val().toString();
        return true;
    };
    const popup = new Popup(editorHtml, POPUP_TYPE.CONFIRM, '', { okButton: 'Save', cancelButton: 'Cancel', wide: true, large: true, onClosing: saveValue });
    const popupResult = popup.show();
    const checkPlaceholders = () => {
        workflow = $('#comfyui_gen_comfy_workflow_editor_workflow').val().toString();
        $('.comfyui_gen_comfy_workflow_editor_placeholder_list > li[data-placeholder]').each(function () {
            const key = this.getAttribute('data-placeholder');
            const found = workflow.search(`"%${key}%"`) !== -1;
            this.classList[found ? 'remove' : 'add']('comfyui_gen_workflow_editor_not_found');
        });
    };
    $('#comfyui_gen_comfy_workflow_editor_name').text(profile.comfy_workflow);
    $('#comfyui_gen_comfy_workflow_editor_workflow').val(workflow);
    const addPlaceholderDom = (placeholder) => {
        const el = $(`
            <li class="comfyui_gen_workflow_editor_not_found" data-placeholder="${placeholder.find}">
                <span class="comfyui_gen_workflow_editor_custom_remove" title="Remove custom placeholder">⊘</span>
                <span class="comfyui_gen_workflow_editor_custom_final">"%${placeholder.find}%"</span><br>
                <input placeholder="Placeholder name" title="Placeholder name" type="text" class="text_pole comfyui_gen_workflow_editor_custom_find" value=""><br>
                <input placeholder="Setting value" title="Setting value" type="text" class="text_pole comfyui_gen_workflow_editor_custom_replace">
            </li>
        `);
        $('#comfyui_gen_comfy_workflow_editor_placeholder_list_custom').append(el);
        el.find('.comfyui_gen_comfy_workflow_editor_custom_find').val(placeholder.find);
        el.find('.comfyui_gen_comfy_workflow_editor_custom_find').on('input', function () {
            if (!(this instanceof HTMLInputElement)) {
                return;
            }
            placeholder.find = this.value;
            el.find('.comfyui_gen_comfy_workflow_editor_custom_final').text(`"%${this.value}%"`);
            el.attr('data-placeholder', `${this.value}`);
            checkPlaceholders();
            saveSettingsDebounced();
        });
        el.find('.comfyui_gen_comfy_workflow_editor_custom_replace').val(placeholder.replace);
        el.find('.comfyui_gen_comfy_workflow_editor_custom_replace').on('input', function () {
            if (!(this instanceof HTMLInputElement)) {
                return;
            }
            placeholder.replace = this.value;
            saveSettingsDebounced();
        });
        el.find('.comfyui_gen_comfy_workflow_editor_custom_remove').on('click', () => {
            el.remove();
            const placeholders = profile.comfy_placeholders;
            const index = placeholders.indexOf(placeholder);
            if (index !== -1) {
                placeholders.splice(index, 1);
            }
            saveSettingsDebounced();
        });
    };
    $('#comfyui_gen_comfy_workflow_editor_placeholder_add').on('click', () => {
        if (!profile.comfy_placeholders) {
            profile.comfy_placeholders = [];
        }
        const placeholder = {
            find: '',
            replace: '',
        };
        profile.comfy_placeholders.push(placeholder);
        addPlaceholderDom(placeholder);
        saveSettingsDebounced();
    });
    (profile.comfy_placeholders ?? []).forEach(placeholder => {
        addPlaceholderDom(placeholder);
    });
    checkPlaceholders();
    $('#comfyui_gen_comfy_workflow_editor_workflow').on('input', checkPlaceholders);
    if (await popupResult) {
        const response = await fetch('/api/sd/comfy/save-workflow', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify({
                file_name: profile.comfy_workflow,
                workflow: workflow,
            }),
        });
        if (!response.ok) {
            const text = await response.text();
            toastr.error(`Failed to save workflow.\n\n${text}`);
        }
    }
}

async function onComfyNewWorkflowClick() {
    const profile = getActiveGenerationProfile();
    let name = await callGenericPopup('Workflow name:', POPUP_TYPE.INPUT);
    if (!name) {
        return;
    }
    if (!String(name).toLowerCase().endsWith('.json')) {
        name += '.json';
    }
    profile.comfy_workflow = name;
    const response = await fetch('/api/sd/comfy/save-workflow', {
        method: 'POST',
        headers: getRequestHeaders(),
        body: JSON.stringify({
            file_name: profile.comfy_workflow,
            workflow: '',
        }),
    });
    if (!response.ok) {
        const text = await response.text();
        toastr.error(`Failed to save workflow.\n\n${text}`);
    }
    saveSettingsDebounced();
    await loadComfyWorkflows();
    await delay(200);
    await onComfyOpenWorkflowEditorClick();
}

async function onComfyDeleteWorkflowClick() {
    const profile = getActiveGenerationProfile();
    const confirm = await callGenericPopup(t`Delete the workflow? This action is irreversible.`, POPUP_TYPE.CONFIRM, '', { okButton: t`Delete`, cancelButton: t`Cancel` });
    if (!confirm) {
        return;
    }
    const response = await fetch('/api/sd/comfy/delete-workflow', {
        method: 'POST',
        headers: getRequestHeaders(),
        body: JSON.stringify({
            file_name: profile.comfy_workflow,
        }),
    });
    if (!response.ok) {
        const text = await response.text();
        toastr.error(`Failed to save workflow.\n\n${text}`);
    }
    await loadComfyWorkflows();
    onComfyWorkflowChange();
}

async function onComfyRenameWorkflowClick() {
    const profile = getActiveGenerationProfile();
    const oldName = profile.comfy_workflow;

    if (!oldName) {
        return;
    }

    let newName = await callGenericPopup(t`Enter new workflow name:`, POPUP_TYPE.INPUT, oldName);

    if (!newName) {
        return;
    }

    newName = String(newName).trim();

    if (!newName.toLowerCase().endsWith('.json')) {
        newName += '.json';
    }

    if (newName === oldName) {
        return;
    }

    const existingWorkflow = Array
        .from(document.querySelectorAll('#comfyui_gen_comfy_workflow option'))
        .find(opt => opt instanceof HTMLOptionElement && opt.value === newName);

    if (existingWorkflow) {
        toastr.warning(t`A workflow with that name already exists`);
        return;
    }

    const response = await fetch('/api/sd/comfy/rename-workflow', {
        method: 'POST',
        headers: getRequestHeaders(),
        body: JSON.stringify({
            old_name: oldName,
            new_name: newName,
        }),
    });

    if (!response.ok) {
        const text = await response.text();
        toastr.error(t`Failed to rename workflow.\n\n${text}`);
        return;
    }

    for (const candidateProfile of Object.values(extension_settings.comfyui_gen.generation_profiles)) {
        if (candidateProfile.comfy_workflow === oldName) {
            candidateProfile.comfy_workflow = newName;
        }
    }
    saveSettingsDebounced();
    await loadComfyWorkflows();
}

/**
 * Sends a chat message with the generated image.
 * @param {string} prompt Prompt used for the image generation
 * @param {string} image Base64 encoded image
 * @param {number} generationType Generation type of the image
 * @param {string} additionalNegativePrefix Additional negative prompt used for the image generation
 * @param {string} initiator The initiator of the image generation
 * @param {string} prefixedPrompt Prompt with an attached specific prefix
 * @param {string} format Format of the image (e.g., 'png', 'jpg')
 */
async function sendMessage(prompt, image, generationType, additionalNegativePrefix, initiator, prefixedPrompt, format) {
    const context = getContext();
    const name = context.groupId ? systemUserName : context.name2;
    const mediaType = isVideo(format) ? MEDIA_TYPE.VIDEO : MEDIA_TYPE.IMAGE;
    const profile = getGenerationProfile(mediaType === MEDIA_TYPE.VIDEO ? 'video' : 'image');
    const template = profile.prompts[generationMode.MESSAGE];
    const messageText = substituteParamsExtended(template, { char: name, prompt: prompt, prefixedPrompt: prefixedPrompt });
    /** @type {MediaAttachment} */
    const mediaAttachment = {
        url: image,
        type: mediaType,
        title: prompt,
        generation_type: generationType,
        negative: additionalNegativePrefix,
        source: MEDIA_SOURCE.GENERATED,
    };
    /** @type {ChatMessage} */
    const message = {
        name: name,
        is_user: false,
        is_system: !getVisibilityByInitiator(initiator),
        send_date: getMessageTimeStamp(),
        mes: messageText,
        extra: {
            media: [mediaAttachment],
            media_display: MEDIA_DISPLAY.GALLERY,
            media_index: 0,
            inline_image: false,
        },
    };
    context.chat.push(message);
    const messageId = context.chat.length - 1;
    await eventSource.emit(event_types.MESSAGE_RECEIVED, messageId, 'extension');
    context.addOneMessage(message);
    await eventSource.emit(event_types.CHARACTER_MESSAGE_RENDERED, messageId, 'extension');
    await context.saveChat();
    setTimeout(() => context.scrollOnMediaLoad(), debounce_timeout.short);
}

/**
 * Gets the visibility of the resulting message based on the initiator.
 * @param {string} initiator Generation initiator
 * @returns {boolean} Is resulting message visible
 */
function getVisibilityByInitiator(initiator) {
    switch (initiator) {
        case initiators.interactive:
            return !!extension_settings.comfyui_gen.interactive_visible;
        case initiators.wand:
            return !!extension_settings.comfyui_gen.wand_visible;
        case initiators.command:
            return !!extension_settings.comfyui_gen.command_visible;
        case initiators.tool:
            return !!extension_settings.comfyui_gen.tool_visible;
        default:
            return false;
    }
}

async function addSDGenButtons() {
    const buttonHtml = await renderExtensionTemplateAsync('third-party/comfyui-gen', 'button');
    const dropdownHtml = await renderExtensionTemplateAsync('third-party/comfyui-gen', 'dropdown');

    $('#sd_wand_container').append(buttonHtml);
    $(document.body).append(dropdownHtml);
    const quickButtonContainer = $('<div>', {
        id: 'comfyui_gen_quick_buttons',
        role: 'group',
        'aria-label': 'ComfyUI quick generation buttons',
    });
    const sendButton = $('#send_but');
    if (sendButton.length) {
        sendButton.before(quickButtonContainer);
    } else {
        $('#rightSendForm').append(quickButtonContainer);
    }

    const button = $('#comfyui_gen_gen');
    const dropdown = $('#comfyui_gen_dropdown');
    dropdown.hide();

    let popper = Popper.createPopper(button.get(0), dropdown.get(0), {
        placement: 'top',
    });

    $(document).on('click', '.comfyui_gen_message_gen', (e) => sdMessageButton($(e.currentTarget), { animate: false }));
    $(document).on('click', '.comfyui_gen_quick_button', (e) => {
        generatePicture(initiators.wand, {}, e.currentTarget.dataset.param, undefined, undefined, e.currentTarget.dataset.mediaType);
    });
    $(document).on('keydown', '.comfyui_gen_quick_button', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.currentTarget.click();
        }
    });

    button.on('click touchend', function (e) {
        e.preventDefault();
        e.stopPropagation();

        if (!dropdown.is(':visible')) {
            dropdown.fadeIn(animation_duration);
            popper.update();
        } else {
            dropdown.fadeOut(animation_duration);
        }
    });

    $(document).on('click touchend', function (e) {
        const target = $(e.target);
        if (target.is(dropdown) || target.closest(dropdown).length) return;
        dropdown.fadeOut(animation_duration);
    });

    $('#comfyui_gen_dropdown [id]').on('click', function () {
        dropdown.fadeOut(animation_duration);
        const id = $(this).attr('id');
        const action = quickGenerationActions.find(option => option.dropdownId === id);

        if (action) {
            console.log('doing /comfyui-gen ' + action.param);
            generatePicture(initiators.wand, {}, action.param, undefined, undefined, action.mediaType);
        }
    });
}

function renderQuickGenerationButtons() {
    const container = $('#comfyui_gen_quick_buttons');
    if (!container.length) {
        return;
    }

    container.empty();
    for (const action of quickGenerationActions) {
        if (!extension_settings.comfyui_gen[action.settingKey]) {
            continue;
        }

        const button = $('<div>', {
            class: `comfyui_gen_quick_button interactable fa-solid ${action.icon}`,
            role: 'button',
            tabindex: 0,
            title: `Generate with ComfyUI: ${action.label}`,
            'aria-label': action.label,
            'data-param': action.param,
            'data-media-type': action.mediaType,
        });
        container.append(button);
    }
}

function isValidState() {
    switch (extension_settings.comfyui_gen.source) {
        case sources.extras:
            return modules.includes('sd');
        case sources.horde:
            return true;
        case sources.auto:
            return !!extension_settings.comfyui_gen.auto_url;
        case sources.sdcpp:
            return !!extension_settings.comfyui_gen.sdcpp_url;
        case sources.drawthings:
            return !!extension_settings.comfyui_gen.drawthings_url;
        case sources.vlad:
            return !!extension_settings.comfyui_gen.vlad_url;
        case sources.novel:
            return secret_state[SECRET_KEYS.NOVEL];
        case sources.openai:
            return secret_state[SECRET_KEYS.OPENAI];
        case sources.aimlapi:
            return secret_state[SECRET_KEYS.AIMLAPI];
        case sources.comfy:
            switch (extension_settings.comfyui_gen.comfy_type) {
                case comfyTypes.runpod_serverless:
                    return !!extension_settings.comfyui_gen.comfy_runpod_url &&
                        secret_state[SECRET_KEYS.COMFY_RUNPOD];
                case comfyTypes.standard:
                    return !!extension_settings.comfyui_gen.comfy_url;
                default:
                    return false;
            }
        case sources.togetherai:
            return secret_state[SECRET_KEYS.TOGETHERAI];
        case sources.pollinations:
            return secret_state[SECRET_KEYS.POLLINATIONS];
        case sources.stability:
            return secret_state[SECRET_KEYS.STABILITY];
        case sources.huggingface:
            return secret_state[SECRET_KEYS.HUGGINGFACE];
        case sources.chutes:
            return secret_state[SECRET_KEYS.CHUTES];
        case sources.electronhub:
            return secret_state[SECRET_KEYS.ELECTRONHUB];
        case sources.nanogpt:
            return secret_state[SECRET_KEYS.NANOGPT];
        case sources.bfl:
            return secret_state[SECRET_KEYS.BFL];
        case sources.falai:
            return secret_state[SECRET_KEYS.FALAI];
        case sources.xai:
            return secret_state[SECRET_KEYS.XAI];
        case sources.google:
            return secret_state[SECRET_KEYS.MAKERSUITE] || secret_state[SECRET_KEYS.VERTEXAI] || secret_state[SECRET_KEYS.VERTEXAI_SERVICE_ACCOUNT];
        case sources.zai:
            return secret_state[SECRET_KEYS.ZAI];
        case sources.openrouter:
            return secret_state[SECRET_KEYS.OPENROUTER];
        case sources.workersai:
            return !!oai_settings.workers_ai_account_id && secret_state[SECRET_KEYS.WORKERS_AI];
        default:
            return false;
    }
}

/** @type {WeakMap<HTMLElement, AbortController>} */
const buttonAbortControllers = new WeakMap();

/**
 * "Paintbrush" button handler to generate a new image for a message.
 * @param {JQuery<HTMLElement>} $icon The click target.
 * @param {Object} [options] Additional options for image generation.
 * @param {boolean} [options.animate] Whether to animate the media during generation.
 * @returns {Promise<void>} A promise that resolves when the image generation process is complete.
 */
async function sdMessageButton($icon, { animate } = {}) {
    /**
     * Sets the icon to indicate busy or idle state.
     * @param {boolean} isBusy Whether the icon should indicate a busy state.
     */
    function setBusyIcon(isBusy) {
        $icon.toggleClass(classes.idle, !isBusy);
        $icon.toggleClass(classes.busy, isBusy);
        $media.toggleClass(classes.animation, isBusy);
    }

    let $media = jQuery();

    const classes = { busy: 'fa-hourglass', idle: 'fa-paintbrush', animation: 'fa-fade' };
    const context = getContext();
    const abortController = (() => {
        const nativeElement = $icon.get(0);
        if (buttonAbortControllers.has(nativeElement)) {
            return buttonAbortControllers.get(nativeElement);
        } else {
            const controller = new AbortController();
            buttonAbortControllers.set(nativeElement, controller);
            return controller;
        }
    })();

    if ($icon.hasClass(classes.busy)) {
        abortController.abort('Aborted by user');
        console.log('SD: Image generation aborted by user');
        return;
    }

    const messageElement = $icon.closest('.mes');
    const messageId = Number(messageElement.attr('mesid'));

    /** @type {ChatMessage} */
    const message = context.chat[messageId];

    if (!message) {
        console.error('Could not find message for SD generation button');
        return;
    }

    if (!message.extra || typeof message.extra !== 'object') {
        message.extra = {};
    }

    if (!Array.isArray(message.extra.media)) {
        message.extra.media = [];
    }

    if (!message.extra.media.length && !message.extra.media_display) {
        message.extra.media_display = MEDIA_DISPLAY.GALLERY;
    }

    /** @type {MediaAttachment} */
    const selectedMedia = message.extra.media.length > 0
        ? (message.extra.media[message.extra.media_index] ?? message.extra.media[message.extra.media.length - 1])
        : { url: '', title: message.mes, type: MEDIA_TYPE.IMAGE, generation_type: generationMode.FREE };

    if (animate && message.extra.media.length > 0) {
        const index = message.extra.media.indexOf(selectedMedia);
        $media = messageElement.find(`.mes_media_container[data-index="${index}"]`).find('.mes_img, .mes_video');
    }

    const newMediaAttachment = await generateMediaSwipe(
        selectedMedia,
        message,
        () => setBusyIcon(true),
        () => setBusyIcon(false),
        abortController,
    );

    if (!newMediaAttachment) {
        return;
    }

    // If already contains an image and it's not inline - leave it as is
    message.extra.inline_image = !(message.extra.media.length && !message.extra.inline_image);
    message.extra.media.push(newMediaAttachment);
    message.extra.media_index = message.extra.media.length - 1;

    appendMediaToMessage(message, messageElement, SCROLL_BEHAVIOR.KEEP);

    await context.saveChat();
}

async function onCharacterPromptShareInput() {
    // Not a valid state to share character prompt
    if (this_chid === undefined || selected_group) {
        return;
    }

    const shouldShare = !!$('#comfyui_gen_character_prompt_share').prop('checked');

    if (shouldShare) {
        await writePromptFields(this_chid);
    } else {
        await writeExtensionField(this_chid, 'comfyui_gen_character_prompt', null);
    }
}

async function writePromptFields(characterId) {
    const key = getCharaFilename(characterId);
    const promptPrefix = key ? (extension_settings.comfyui_gen.character_prompts[key] || '') : '';
    const negativePromptPrefix = key ? (extension_settings.comfyui_gen.character_negative_prompts[key] || '') : '';
    const promptObject = {
        positive: promptPrefix,
        negative: negativePromptPrefix,
    };
    await writeExtensionField(characterId, 'comfyui_gen_character_prompt', promptObject);
}

/**
 * Generates a new media attachment based on the provided media attachment metadata.
 * @param {MediaAttachment} mediaAttachment - The media attachment metadata.
 * @param {ChatMessage} message - The chat message containing the media attachment.
 * @param {Function} onStart - Callback function to be called when generation starts.
 * @param {Function} onComplete - Callback function to be called when generation completes.
 * @param {AbortController} abortController - An AbortController to handle cancellation of the generation process.
 * @returns {Promise<MediaAttachment|null>} - A promise that resolves to the newly generated media attachment, or null if generation failed or was aborted.
 */
async function generateMediaSwipe(mediaAttachment, message, onStart, onComplete, abortController = new AbortController()) {
    const stopListener = () => abortController.abort('Aborted by user');
    const generationType = mediaAttachment.generation_type ?? message?.extra?.generationType ?? generationMode.FREE;
    const mediaType = mediaAttachment.type === MEDIA_TYPE.VIDEO ? 'video' : 'image';
    const profile = structuredClone(getGenerationProfile(mediaType));
    const ui = getGenerationUiLabels(mediaType);
    profile.seed = profile.seed >= 0 ? Math.round(Math.random() * (Math.pow(2, 32) - 1)) : -1;
    let dimensions = { width: profile.width, height: profile.height };

    /** @type {MediaAttachment} */
    const result = {
        url: '',
        type: MEDIA_TYPE.IMAGE,
        source: MEDIA_SOURCE.GENERATED,
    };

    let loaderHandle = ActionLoaderHandle.EMPTY;

    try {
        const callback = (_a, _b, _c, _d, _e, _f, format) => { result.type = isVideo(format) ? MEDIA_TYPE.VIDEO : MEDIA_TYPE.IMAGE; };
        const savedPrompt = mediaAttachment.title ?? message.extra.title ?? '';
        const savedNegative = mediaAttachment.negative ?? message.extra.negative ?? '';
        const refineArgs = {
            negative: savedNegative,
            resolution: mediaAttachment.width && mediaAttachment.height ? `${mediaAttachment.width}x${mediaAttachment.height}` : null,
        };
        const prompt = await refinePrompt(savedPrompt, refineArgs, profile, mediaType);
        dimensions = setTypeSpecificDimensions(generationType, refineArgs.resolution ? mediaAttachment : null, profile);

        const context = getContext();
        const characterName = context.groupId
            ? context.groups[Object.keys(context.groups).filter(x => context.groups[x].id === context.groupId)[0]]?.id?.toString()
            : context.characters[context.characterId]?.name;

        // Show non-blocking stoppable toast for this generation
        loaderHandle = loader.show({
            blocking: false,
            slug: `${MODULE_NAME}-${mediaType}-generation`,
            title: ui.title,
            message: ui.generating,
            onStop: stopListener,
        });

        onStart();
        result.url = await sendGenerationRequest(generationType, prompt, refineArgs.negative, characterName, callback, initiators.swipe, abortController.signal, mediaType, profile);
        result.generation_type = generationType;
        result.title = prompt;
        result.negative = refineArgs.negative;
        if (refineArgs.resolution) {
            result.width = mediaAttachment.width;
            result.height = mediaAttachment.height;
        }
    } finally {
        onComplete();
        restoreOriginalDimensions(dimensions, profile);
        await loaderHandle.hide();
    }

    if (!result.url) {
        return null;
    }

    return result;
}

/**
 * Applies the command arguments to the extension settings.
 * @typedef {import('../../../slash-commands/SlashCommand.js').NamedArguments} NamedArguments
 * @typedef {import('../../../slash-commands/SlashCommand.js').NamedArgumentsCapture} NamedArgumentsCapture
 * @param {NamedArguments | NamedArgumentsCapture} args - Command arguments
 * @returns {Record<string, any>} - Current settings before applying the command arguments
 */
function applyCommandArguments(args) {
    const overrideSettings = {};
    const currentSettings = {};
    const settingMap = {
        'edit': 'refine_mode',
        'extend': 'free_extend',
        'multimodal': 'multimodal_captioning',
        'seed': 'seed',
        'width': 'width',
        'height': 'height',
        'steps': 'steps',
        'cfg': 'scale',
        'skip': 'clip_skip',
        'model': 'model',
        'sampler': 'sampler',
        'scheduler': 'scheduler',
        'vae': 'vae',
        'upscaler': 'hr_upscaler',
        'scale': 'hr_scale',
        'hires': 'enable_hr',
        'denoise': 'denoising_strength',
        '2ndpass': 'hr_second_pass_steps',
        'faces': 'restore_faces',
        'processing': 'minimal_prompt_processing',
    };
    const enumHandlers = {
        'processing': (value) => {
            if (/standard/gi.test(String(value))) {
                return false;
            }
            if (/minimal/gi.test(String(value))) {
                return true;
            }
        },
    };

    for (const [param, setting] of Object.entries(settingMap)) {
        if (args[param] === undefined || defaultSettings[setting] === undefined) {
            continue;
        }
        currentSettings[setting] = extension_settings.comfyui_gen[setting];
        const value = String(args[param]);
        const enumHandler = enumHandlers[param];
        if (typeof enumHandler === 'function') {
            const enumValue = enumHandler(value);
            if (enumValue !== undefined) {
                overrideSettings[setting] = enumValue;
            }
            continue;
        }
        const type = typeof defaultSettings[setting];
        switch (type) {
            case 'boolean':
                overrideSettings[setting] = isTrueBoolean(value) || !isFalseBoolean(value);
                break;
            case 'number':
                overrideSettings[setting] = Number(value);
                break;
            default:
                overrideSettings[setting] = value;
                break;
        }
    }

    Object.assign(extension_settings.comfyui_gen, overrideSettings);
    return currentSettings;
}

function registerFunctionTool() {
    if (!extension_settings.comfyui_gen.function_tool) {
        return ToolManager.unregisterFunctionTool('GenerateComfyUIImage');
    }

    ToolManager.registerFunctionTool({
        name: 'GenerateComfyUIImage',
        displayName: 'Generate ComfyUI Image',
        description: [
            'Generate an image from a given text prompt.',
            'Use when a user asks to generate an image, imagine a concept or an item, send a picture of a scene, a selfie, etc.',
        ].join(' '),
        parameters: Object.freeze({
            $schema: 'http://json-schema.org/draft-04/schema#',
            type: 'object',
            properties: {
                prompt: {
                    type: 'string',
                    description: getGenerationProfile('image').prompts[generationMode.TOOL] || defaultGenerationProfiles.image.prompts[generationMode.TOOL],
                },
            },
            required: [
                'prompt',
            ],
        }),
        action: async (args) => {
            if (!isValidState()) throw new Error('Image generation is not configured.');
            if (!args) throw new Error('Missing arguments');
            if (!args.prompt) throw new Error('Missing prompt');
            const url = await generatePicture(initiators.tool, {}, args.prompt, undefined, undefined, 'image');
            return encodeURI(url);
        },
    });
}

export async function init() {
    extension_settings.comfyui_gen ??= {};
    await addSDGenButtons();

    const getSelectEnumProvider = (id, text) => () => Array.from(document.querySelectorAll(`#${id} > [value]`)).map(x => new SlashCommandEnumValue(x.getAttribute('value'), text ? x.textContent : null));

    SlashCommandParser.addCommandObject(SlashCommand.fromProps({
        name: 'comfyui-gen',
        returns: 'URL of the generated image, or an empty string if the generation failed',
        callback: async (args, trigger) => {
            const currentSettings = applyCommandArguments(args);

            try {
                const url = await generatePicture(initiators.command, args, String(trigger));

                // Save override width/height into a message result
                if (!isTrueBoolean(args?.quiet?.toString()) && Object.hasOwn(args, 'width') && Object.hasOwn(args, 'height')) {
                    const context = getContext();
                    const message = context.chat.at(-1);
                    if (Array.isArray(message?.extra?.media) && message.extra.media.length > 0) {
                        const mediaAttachment = message.extra.media.findLast(m => m.url === url);
                        if (mediaAttachment) {
                            mediaAttachment.width = extension_settings.comfyui_gen.width;
                            mediaAttachment.height = extension_settings.comfyui_gen.height;
                            await context.saveChat();
                        }
                    }
                }

                return url;
            } catch (error) {
                console.error('Failed to generate image:', error);
                return '';
            } finally {
                if (Object.keys(currentSettings).length) {
                    Object.assign(extension_settings.comfyui_gen, currentSettings);
                    saveSettingsDebounced();
                }
            }
        },
        namedArgumentList: [
            new SlashCommandNamedArgument(
                'quiet', 'whether to post the generated image to chat', [ARGUMENT_TYPE.BOOLEAN], false, false, 'false',
            ),
            new SlashCommandNamedArgument(
                'gallery', 'whether to save the generated image to the character gallery', [ARGUMENT_TYPE.BOOLEAN], false, false, 'true',
            ),
            SlashCommandNamedArgument.fromProps({
                name: 'negative',
                description: 'negative prompt prefix',
                typeList: [ARGUMENT_TYPE.STRING],
                isRequired: false,
                acceptsMultiple: false,
            }),
            SlashCommandNamedArgument.fromProps({
                name: 'extend',
                description: 'auto-extend free mode prompts with the LLM',
                typeList: [ARGUMENT_TYPE.BOOLEAN],
                enumProvider: commonEnumProviders.boolean('trueFalse'),
                isRequired: false,
                acceptsMultiple: false,
            }),
            SlashCommandNamedArgument.fromProps({
                name: 'edit',
                description: 'edit the prompt before generation',
                typeList: [ARGUMENT_TYPE.BOOLEAN],
                enumProvider: commonEnumProviders.boolean('trueFalse'),
                isRequired: false,
                acceptsMultiple: false,
            }),
            SlashCommandNamedArgument.fromProps({
                name: 'multimodal',
                description: 'use multimodal captioning (for portraits only)',
                typeList: [ARGUMENT_TYPE.BOOLEAN],
                enumProvider: commonEnumProviders.boolean('trueFalse'),
                isRequired: false,
                acceptsMultiple: false,
            }),
            SlashCommandNamedArgument.fromProps({
                name: 'snap',
                description: 'snap auto-adjusted dimensions to the nearest known resolution (portraits and backgrounds only)',
                typeList: [ARGUMENT_TYPE.BOOLEAN],
                enumProvider: commonEnumProviders.boolean('trueFalse'),
                isRequired: false,
                acceptsMultiple: false,
            }),
            SlashCommandNamedArgument.fromProps({
                name: 'processing',
                description: 'level of response prompt processing returned by the LLM',
                typeList: [ARGUMENT_TYPE.STRING],
                enumList: [
                    new SlashCommandEnumValue('standard', 'Standard prompt processing'),
                    new SlashCommandEnumValue('minimal', 'Minimal prompt processing'),
                ],
                isRequired: false,
                acceptsMultiple: false,
            }),
            SlashCommandNamedArgument.fromProps({
                name: 'seed',
                description: 'random seed',
                isRequired: false,
                typeList: [ARGUMENT_TYPE.NUMBER],
                acceptsMultiple: false,
            }),
            SlashCommandNamedArgument.fromProps({
                name: 'width',
                description: 'image width',
                isRequired: false,
                typeList: [ARGUMENT_TYPE.NUMBER],
                acceptsMultiple: false,
            }),
            SlashCommandNamedArgument.fromProps({
                name: 'height',
                description: 'image height',
                isRequired: false,
                typeList: [ARGUMENT_TYPE.NUMBER],
                acceptsMultiple: false,
            }),
            SlashCommandNamedArgument.fromProps({
                name: 'steps',
                description: 'number of steps',
                isRequired: false,
                typeList: [ARGUMENT_TYPE.NUMBER],
                acceptsMultiple: false,
            }),
            SlashCommandNamedArgument.fromProps({
                name: 'cfg',
                description: 'CFG scale',
                isRequired: false,
                typeList: [ARGUMENT_TYPE.NUMBER],
                acceptsMultiple: false,
            }),
            SlashCommandNamedArgument.fromProps({
                name: 'skip',
                description: 'CLIP skip layers',
                isRequired: false,
                typeList: [ARGUMENT_TYPE.NUMBER],
                acceptsMultiple: false,
            }),
            SlashCommandNamedArgument.fromProps({
                name: 'model',
                description: 'model override',
                isRequired: false,
                typeList: [ARGUMENT_TYPE.STRING],
                acceptsMultiple: false,
                forceEnum: true,
                enumProvider: getSelectEnumProvider('comfyui_gen_model', true),
            }),
            SlashCommandNamedArgument.fromProps({
                name: 'sampler',
                description: 'sampler override',
                isRequired: false,
                typeList: [ARGUMENT_TYPE.STRING],
                acceptsMultiple: false,
                forceEnum: true,
                enumProvider: getSelectEnumProvider('comfyui_gen_sampler', false),
            }),
            SlashCommandNamedArgument.fromProps({
                name: 'scheduler',
                description: 'scheduler override',
                isRequired: false,
                typeList: [ARGUMENT_TYPE.STRING],
                acceptsMultiple: false,
                forceEnum: true,
                enumProvider: getSelectEnumProvider('comfyui_gen_scheduler', false),
            }),
            SlashCommandNamedArgument.fromProps({
                name: 'vae',
                description: 'VAE name override',
                isRequired: false,
                typeList: [ARGUMENT_TYPE.STRING],
                acceptsMultiple: false,
                forceEnum: true,
                enumProvider: getSelectEnumProvider('comfyui_gen_vae', false),
            }),
            SlashCommandNamedArgument.fromProps({
                name: 'upscaler',
                description: 'upscaler override',
                isRequired: false,
                typeList: [ARGUMENT_TYPE.STRING],
                acceptsMultiple: false,
                forceEnum: true,
                enumProvider: getSelectEnumProvider('comfyui_gen_hr_upscaler', false),
            }),
            SlashCommandNamedArgument.fromProps({
                name: 'hires',
                description: 'enable high-res fix',
                isRequired: false,
                typeList: [ARGUMENT_TYPE.BOOLEAN],
                acceptsMultiple: false,
                enumProvider: commonEnumProviders.boolean('trueFalse'),
            }),
            SlashCommandNamedArgument.fromProps({
                name: 'scale',
                description: 'upscale amount',
                isRequired: false,
                typeList: [ARGUMENT_TYPE.NUMBER],
                acceptsMultiple: false,
            }),
            SlashCommandNamedArgument.fromProps({
                name: 'denoise',
                description: 'denoising strength',
                isRequired: false,
                typeList: [ARGUMENT_TYPE.NUMBER],
                acceptsMultiple: false,
            }),
            SlashCommandNamedArgument.fromProps({
                name: '2ndpass',
                description: 'second pass steps',
                isRequired: false,
                typeList: [ARGUMENT_TYPE.NUMBER],
                acceptsMultiple: false,
            }),
            SlashCommandNamedArgument.fromProps({
                name: 'faces',
                description: 'restore faces',
                isRequired: false,
                typeList: [ARGUMENT_TYPE.BOOLEAN],
                acceptsMultiple: false,
                enumProvider: commonEnumProviders.boolean('trueFalse'),
            }),
        ],
        unnamedArgumentList: [
            new SlashCommandArgument(
                'argument', [ARGUMENT_TYPE.STRING], false, false, null, Object.values(triggerWords).flat(),
            ),
        ],
        helpString: `
            <div>
                Requests to generate an image and posts it to chat (unless <code>quiet=true</code> argument is specified). The image is saved to the character gallery by default; use <code>gallery=false</code> to save to the root of the user images directory.
            </div>
            <div>
                Supported arguments: <code>${Object.values(triggerWords).flat().join(', ')}</code>.
            </div>
            <div>
                Anything else would trigger a "free mode" to make generate whatever you prompted. Example: <code>/comfyui-gen apple tree</code> would generate a picture of an apple tree. Returns a link to the generated image.
            </div>
        `,
    }));

    SlashCommandParser.addCommandObject(SlashCommand.fromProps({
        name: 'comfyui-gen-source',
        returns: 'a name of the current generation source',
        unnamedArgumentList: [
            SlashCommandArgument.fromProps({
                description: 'source name',
                typeList: [ARGUMENT_TYPE.STRING],
                isRequired: false,
                forceEnum: true,
                enumProvider: getSelectEnumProvider('comfyui_gen_source', true),
            }),
        ],
        helpString: 'If an argument is provided, change the source of the image generation, e.g. <code>/comfyui-gen-source comfy</code>. Returns the current source.',
        callback: async (_args, name) => {
            if (!name) {
                return extension_settings.comfyui_gen.source;
            }
            const isKnownSource = Object.keys(sources).includes(String(name));
            if (!isKnownSource) {
                throw new Error('The value provided is not a valid image generation source.');
            }
            const option = document.querySelector(`#comfyui_gen_source [value="${name}"]`);
            if (!(option instanceof HTMLOptionElement)) {
                throw new Error('Could not find the source option in the dropdown.');
            }
            option.selected = true;
            await onSourceChange();
            return extension_settings.comfyui_gen.source;
        },
    }));

    SlashCommandParser.addCommandObject(SlashCommand.fromProps({
        name: 'comfyui-gen-style',
        returns: 'a name of the current style',
        unnamedArgumentList: [
            SlashCommandArgument.fromProps({
                description: 'style name',
                typeList: [ARGUMENT_TYPE.STRING],
                isRequired: false,
                forceEnum: true,
                enumProvider: getSelectEnumProvider('comfyui_gen_style', false),
            }),
        ],
        helpString: 'If an argument is provided, change the style of the image generation, e.g. <code>/comfyui-gen-style MyStyle</code>. Returns the current style.',
        callback: async (_args, name) => {
            if (!name) {
                return getActiveGenerationProfile().style;
            }
            const option = document.querySelector(`#comfyui_gen_style [value="${name}"]`);
            if (!(option instanceof HTMLOptionElement)) {
                throw new Error('Could not find the style option in the dropdown.');
            }
            option.selected = true;
            onStyleSelect();
            return getActiveGenerationProfile().style;
        },
    }));

    SlashCommandParser.addCommandObject(SlashCommand.fromProps({
        name: 'comfyui-gen-workflow',
        callback: changeComfyWorkflow,
        unnamedArgumentList: [
            SlashCommandArgument.fromProps({
                description: 'workflow name',
                typeList: [ARGUMENT_TYPE.STRING],
                isRequired: true,
                enumProvider: getSelectEnumProvider('comfyui_gen_comfy_workflow', false),
            }),
        ],
        helpString: '(workflowName) - change the workflow to be used for image generation with ComfyUI, e.g. <pre><code>/comfyui-gen-workflow MyWorkflow</code></pre>',
    }));


    const template = await renderExtensionTemplateAsync('third-party/comfyui-gen', 'settings', defaultSettings);
    let settingsContainer = $('#comfyui_gen_container');
    if (!settingsContainer.length) {
        settingsContainer = $('<div>', {
            id: 'comfyui_gen_container',
            class: 'extension_container',
        }).appendTo('#extensions_settings');
    }
    settingsContainer.append(template);
    $('#comfyui_gen_source').on('change', onSourceChange);
    $('#comfyui_gen_generation_profile').on('change', onGenerationProfileChange);
    $('#comfyui_gen_scale').on('input', onScaleInput);
    $('#comfyui_gen_steps').on('input', onStepsInput);
    $('#comfyui_gen_duration').on('input', onDurationInput);
    $('#comfyui_gen_model').on('change', onModelChange);
    $('#comfyui_gen_vae').on('change', onVaeChange);
    $('#comfyui_gen_sampler').on('change', onSamplerChange);
    $('#comfyui_gen_resolution').on('change', onResolutionChange);
    $('#comfyui_gen_scheduler').on('change', onSchedulerChange);
    $('#comfyui_gen_prompt_prefix').on('input', onPromptPrefixInput);
    $('#comfyui_gen_negative_prompt').on('input', onNegativePromptInput);
    $('#comfyui_gen_width').on('input', onWidthInput);
    $('#comfyui_gen_height').on('input', onHeightInput);
    $('#comfyui_gen_horde_nsfw').on('input', onHordeNsfwInput);
    $('#comfyui_gen_horde_karras').on('input', onHordeKarrasInput);
    $('#comfyui_gen_horde_sanitize').on('input', onHordeSanitizeInput);
    $('#comfyui_gen_restore_faces').on('input', onRestoreFacesInput);
    $('#comfyui_gen_enable_hr').on('input', onHighResFixInput);
    $('#comfyui_gen_adetailer_face').on('change', onADetailerFaceChange);
    $('#comfyui_gen_refine_mode').on('input', onRefineModeInput);
    $('#comfyui_gen_character_prompt').on('input', onCharacterPromptInput);
    $('#comfyui_gen_character_negative_prompt').on('input', onCharacterNegativePromptInput);
    $('#comfyui_gen_auto_validate').on('click', validateAutoUrl);
    $('#comfyui_gen_auto_url').on('input', onAutoUrlInput);
    $('#comfyui_gen_auto_auth').on('input', onAutoAuthInput);
    $('#comfyui_gen_sdcpp_validate').on('click', validateSdcppUrl);
    $('#comfyui_gen_sdcpp_url').on('input', onSdcppUrlInput);
    $('#comfyui_gen_drawthings_validate').on('click', validateDrawthingsUrl);
    $('#comfyui_gen_drawthings_url').on('input', onDrawthingsUrlInput);
    $('#comfyui_gen_drawthings_auth').on('input', onDrawthingsAuthInput);
    $('#comfyui_gen_vlad_validate').on('click', validateVladUrl);
    $('#comfyui_gen_vlad_url').on('input', onVladUrlInput);
    $('#comfyui_gen_vlad_auth').on('input', onVladAuthInput);
    $('#comfyui_gen_hr_upscaler').on('change', onHrUpscalerChange);
    $('#comfyui_gen_hr_scale').on('input', onHrScaleInput);
    $('#comfyui_gen_denoising_strength').on('input', onDenoisingStrengthInput);
    $('#comfyui_gen_hr_second_pass_steps').on('input', onHrSecondPassStepsInput);
    $('#comfyui_gen_novel_anlas_guard').on('input', onNovelAnlasGuardInput);
    $('#comfyui_gen_novel_view_anlas').on('click', onViewAnlasClick);
    $('#comfyui_gen_novel_sm').on('input', onNovelSmInput);
    $('#comfyui_gen_novel_sm_dyn').on('input', onNovelSmDynInput);
    $('#comfyui_gen_novel_decrisper').on('input', onNovelDecrisperInput);
    $('#comfyui_gen_novel_variety_boost').on('input', onNovelVarietyBoostInput);
    $('#comfyui_gen_pollinations_enhance').on('input', onPollinationsEnhanceInput);
    $('#comfyui_gen_comfy_type').on('change', onComfyTypeChange);
    $('#comfyui_gen_comfy_validate').on('click', validateComfyUrl);
    $('#comfyui_gen_comfy_runpod_validate').on('click', validateComfyRunPodUrl);
    $('#comfyui_gen_comfy_url').on('input', onComfyUrlInput);
    $('#comfyui_gen_comfy_runpod_url').on('input', onComfyRunPodUrlInput);
    $('#comfyui_gen_comfy_workflow').on('change', onComfyWorkflowChange);
    $('#comfyui_gen_comfy_open_workflow_editor').on('click', onComfyOpenWorkflowEditorClick);
    $('#comfyui_gen_comfy_new_workflow').on('click', onComfyNewWorkflowClick);
    $('#comfyui_gen_comfy_rename_workflow').on('click', onComfyRenameWorkflowClick);
    $('#comfyui_gen_comfy_delete_workflow').on('click', onComfyDeleteWorkflowClick);
    $('#comfyui_gen_style').on('change', onStyleSelect);
    $('#comfyui_gen_save_style').on('click', onSaveStyleClick);
    $('#comfyui_gen_rename_style').on('click', onRenameStyleClick);
    $('#comfyui_gen_delete_style').on('click', onDeleteStyleClick);
    $('#comfyui_gen_character_prompt_block').hide();
    $('#comfyui_gen_interactive_mode').on('input', onInteractiveModeInput);
    $('#comfyui_gen_openai_style').on('change', onOpenAiStyleSelect);
    $('#comfyui_gen_openai_quality').on('change', onOpenAiQualitySelect);
    $('#comfyui_gen_openai_duration').on('input', onOpenAiDurationSelect);
    $('#comfyui_gen_multimodal_captioning').on('input', onMultimodalCaptioningInput);
    $('#comfyui_gen_snap').on('input', onSnapInput);
    $('#comfyui_gen_minimal_prompt_processing').on('input', onMinimalPromptProcessing);
    $('#comfyui_gen_unload_chat_model_before_generation').on('input', onUnloadChatModelBeforeGenerationInput);
    $('#comfyui_gen_clip_skip').on('input', onClipSkipInput);
    $('#comfyui_gen_seed').on('input', onSeedInput);
    $('#comfyui_gen_character_prompt_share').on('input', onCharacterPromptShareInput);
    $('#comfyui_gen_free_extend').on('input', onFreeExtendInput);
    $('#comfyui_gen_wand_visible').on('input', onWandVisibleInput);
    $('#comfyui_gen_command_visible').on('input', onCommandVisibleInput);
    $('#comfyui_gen_interactive_visible').on('input', onInteractiveVisibleInput);
    $('#comfyui_gen_tool_visible').on('input', onToolVisibleInput);
    $('.comfyui_gen_quick_button_toggle').on('input', onQuickGenerationButtonVisibilityInput);
    $('#comfyui_gen_swap_dimensions').on('click', onSwapDimensionsClick);
    $('#comfyui_gen_stability_style_preset').on('change', onStabilityStylePresetChange);
    $('#comfyui_gen_huggingface_model_id').on('input', onHFModelInput);
    $('#comfyui_gen_function_tool').on('input', onFunctionToolInput);
    $('#comfyui_gen_bfl_upsampling').on('input', onBflUpsamplingInput);

    $('#comfyui_gen_google_api').on('input', function () {
        extension_settings.comfyui_gen.google_api = String($(this).val());
        saveSettingsDebounced();
    });
    $('#comfyui_gen_google_enhance').on('input', function () {
        extension_settings.comfyui_gen.google_enhance = $(this).prop('checked');
        saveSettingsDebounced();
    });
    $('#comfyui_gen_google_duration').on('input', function () {
        extension_settings.comfyui_gen.google_duration = Number($(this).val());
        saveSettingsDebounced();
    });
    $('#comfyui_gen_models_refresh').on('click', async () => {
        await loadModels();
    });
    $('#comfyui_gen_electronhub_quality').on('change', function () {
        extension_settings.comfyui_gen.electronhub_quality = String($(this).val());
        saveSettingsDebounced();
    });
    $('#comfyui_gen_openai_quality_gpt').on('input', function () {
        extension_settings.comfyui_gen.openai_quality_gpt = String($(this).val());
        saveSettingsDebounced();
    });

    if (!CSS.supports('field-sizing', 'content')) {
        $('.comfyui_gen_settings .inline-drawer-toggle').on('click', function () {
            initScrollHeight($('#comfyui_gen_prompt_prefix'));
            initScrollHeight($('#comfyui_gen_negative_prompt'));
            initScrollHeight($('#comfyui_gen_character_prompt'));
            initScrollHeight($('#comfyui_gen_character_negative_prompt'));
        });
    }

    for (const [key, value] of Object.entries(resolutionOptions)) {
        const option = document.createElement('option');
        option.value = key;
        option.text = value.name;
        $('#comfyui_gen_resolution').append(option);
    }

    eventSource.on(event_types.EXTRAS_CONNECTED, async () => {
        if (extension_settings.comfyui_gen.source === sources.extras) {
            await loadSettingOptions();
        }
    });

    eventSource.on(event_types.CHAT_CHANGED, onChatChanged);
    // The built-in Stable Diffusion extension already handles this shared event.

    [event_types.SECRET_WRITTEN, event_types.SECRET_DELETED, event_types.SECRET_ROTATED].forEach(event => {
        eventSource.on(event, async (/** @type {string} */ key) => {
            const keySourceMap = {
                [sources.bfl]: SECRET_KEYS.BFL,
                [sources.falai]: SECRET_KEYS.FALAI,
                [sources.stability]: SECRET_KEYS.STABILITY,
                [sources.aimlapi]: SECRET_KEYS.AIMLAPI,
                [sources.comfy]: SECRET_KEYS.COMFY_RUNPOD,
                [sources.pollinations]: SECRET_KEYS.POLLINATIONS,
                [sources.workersai]: SECRET_KEYS.WORKERS_AI,
            };
            const shouldReloadOptions = Object.entries(keySourceMap).some(([k, v]) => k === extension_settings.comfyui_gen.source && v === key);
            if (!shouldReloadOptions) {
                return;
            }
            await loadSettingOptions();
        });
    });

    await loadSettings();
    $('body').addClass('comfyui-gen');

    const getMacroValue = ({ isNegative }) => {
        if (selected_group || this_chid === undefined) {
            return '';
        }

        const key = getCharaFilename(this_chid);
        let characterPrompt = key ? (extension_settings.comfyui_gen.character_prompts[key] || '') : '';
        let negativePrompt = key ? (extension_settings.comfyui_gen.character_negative_prompts[key] || '') : '';

        const context = getContext();
        const sharedPromptData = context?.characters[this_chid]?.data?.extensions?.comfyui_gen_character_prompt;

        if (typeof sharedPromptData?.positive === 'string' && !characterPrompt && sharedPromptData.positive) {
            characterPrompt = sharedPromptData.positive || '';
        }
        if (typeof sharedPromptData?.negative === 'string' && !negativePrompt && sharedPromptData.negative) {
            negativePrompt = sharedPromptData.negative || '';
        }

        return isNegative ? negativePrompt : characterPrompt;
    };

    if (power_user.experimental_macro_engine) {
        macros.register('comfyuiGenCharPrefix', {
            category: MacroCategory.PROMPTS,
            description: t`Character's positive Image Generation prompt prefix`,
            handler: () => getMacroValue({ isNegative: false }),
        });
        macros.register('comfyuiGenCharNegativePrefix', {
            category: MacroCategory.PROMPTS,
            description: t`Character's negative Image Generation prompt prefix`,
            handler: () => getMacroValue({ isNegative: true }),
        });
    } else {
        MacrosParser.registerMacro('comfyuiGenCharPrefix',
            () => getMacroValue({ isNegative: false }),
            t`Character's positive Image Generation prompt prefix`,
        );
        MacrosParser.registerMacro('comfyuiGenCharNegativePrefix',
            () => getMacroValue({ isNegative: true }),
            t`Character's negative Image Generation prompt prefix`,
        );
    }
}
