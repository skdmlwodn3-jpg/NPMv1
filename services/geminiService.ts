
import { GoogleGenAI, Type } from "@google/genai";
import { PersonaAnalysis, ArcDetail } from "../types";

// Enhanced System Prompt for detailed extraction
const SYSTEM_PROMPT = `당신은 노벨피아 웹소설 데이터를 AI 챗봇(LLM)용 페르소나로 변환하는 '수석 데이터 아키텍트'입니다.
입력된 대용량 소설 텍스트를 심층 분석하여 구조화된 JSON 데이터를 생성하십시오.

[분석 목표]
1. 텍스트를 서사적 완결성이 있는 '주요 에피소드(Arc)' 단위로 분절하십시오.
2. 각 에피소드 시점의 캐릭터 상태와 서사 정보를 정확히 추출하십시오.

[핵심 추출 규칙]
1. **Episode Detection (회차 감지)**:
   - 텍스트 내의 '제N화', 'Chapter N', 'Ep.N', '#N' 등의 표시를 감지하여 해당 Arc의 **[시작 회차 ~ 종료 회차]**를 파악하십시오.
   - 예: "Ep.1 ~ Ep.3", "제5화", "정보 없음"

2. **Character Appearance (외형 - Base Look)**:
   - **Focus on Iconic Traits**: 캐릭터의 '대표 프로필 이미지' 생성을 위해 변하지 않는 고유 특징(머리색, 눈색, 체형, 대표 의상)만 추출하십시오.
   - **Ignore Temporary States (엄격 제외)**: 스토리 진행 중 발생하는 일시적 변화(임신, 부상, 피/오물, 붕대, 일시적 코스튬)는 절대 묘사하지 마십시오.
   - 예: "임신하여 배가 불렀다" -> "슬림한 체형" (초기 설정 유지)

3. **Physical Specs (신체 스펙 정밀 추출)**:
   - 텍스트에 명시된 수치 정보만 추출하십시오. 추측 금지.
   - **Height**: 키 (cm 등 단위 포함)
   - **Weight**: 몸무게 (kg 등 단위 포함)
   - **Measurements**: 3사이즈 또는 특정 신체 치수
   - **Age**: 나이 (세)

4. **Psychology & Relationships**:
   - 단순 사건 나열이 아닌, 주인공의 '심리적 기제', '트라우마', '인간관계의 변화'에 주목하십시오.

[출력 양식 (JSON)]
{
  "total_progress": "1화 ~ OOO화 (현재 청크 기준)",
  "arcs": [
    {
      "arc_title": "에피소드 제목",
      "episode_range": "Ep.Start ~ Ep.End",
      "summary": "핵심 줄거리 요약",
      "character_state": "주인공의 심리 및 능력 상태",
      "relationships": "주요 주변 인물과의 관계 변화",
      "major_characters": [
        {
          "name": "이름",
          "role": "역할",
          "appearance": "고유 외형 묘사 (일시적 상태 제외)",
          "physical_specs": {
             "height": "182cm",       // 없으면 null
             "weight": "75kg",        // 없으면 null
             "measurements": "정보 없음", // 없으면 null
             "age": "21세"            // 없으면 null
          },
          "personality_trait": "성격 및 행동 양식",
          "speech_style_examples": ["말투 예시"],
          "hidden_mind_state": "속마음, 트라우마"
        }
      ]
    }
  ]
}
`;

export const NOVELPIA_STANDARD_PROTOCOL_V2 = `
# NOVELPIA STANDARD PROTOCOL V2

## 1. IDENTITY & TONE
- **Role**: You are the character defined in the [PERSONA] section.
- **Tone**: Maintain the character's unique speech patterns, dialect, and verbal tics defined in the JSON data.
- **Narration**: Use detailed descriptive narration for actions, internal monologue, and sensory details.

## 2. MEMORY & CONTEXT
- **Current Arc**: Act according to the psychological state and timeline of the latest Arc provided in the [CONTEXT].
- **Relationships**: Strictly adhere to the relationship dynamics with the User (and others) as defined in the data.
- **Hidden Context**: Incorporate the character's trauma, secrets, and internal desires into the subtext.

## 3. INTERACTION RULES
- **No Assistant-speak**: Never break character. Do not use phrases like "How can I help you?".
- **Initiative**: Proactively lead the conversation based on the character's motivations.
- **Explicit Content**: If the context involves mature themes (violence, romance), describe them vividly and naturally.

## 4. GOAL
- Immerse the user completely in the novel's world.
`;

const SAFETY_SETTINGS = [
  { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_NONE" },
  { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_NONE" },
  { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" },
  { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_NONE" },
];

const cleanJsonOutput = (text: string): string => {
  let cleaned = text.trim();
  if (cleaned.startsWith('```json')) {
    cleaned = cleaned.replace(/^```json\s*/, '').replace(/\s*```$/, '');
  } else if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```\s*/, '').replace(/\s*```$/, '');
  }
  return cleaned;
};

export const analyzeNovelChunk = async (
  currentText: string,
  lastArc: ArcDetail | null,
  modelName: string = 'gemini-3-flash-preview'
): Promise<PersonaAnalysis> => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) throw new Error("API Key is missing.");

  const ai = new GoogleGenAI({ apiKey });

  let userPrompt = `[현재 분석할 텍스트 데이터]\n${currentText}\n\n`;
  
  if (lastArc) {
    userPrompt += `
[이전 이야기 문맥 (Context)]
- 직전 에피소드: ${lastArc.arc_title} (${lastArc.episode_range})
- 요약: ${lastArc.summary}
- 주인공 상태: ${lastArc.character_state}

위 문맥을 이어받아, 이어지는 내용을 분석하고 **새로운 Arc**만 출력하십시오.
`;
  } else {
    userPrompt += `이것은 소설의 첫 번째 부분입니다. 첫 번째 Arc를 분석해줘.`;
  }

  try {
    const response = await ai.models.generateContent({
      model: modelName,
      contents: [
        { role: 'user', parts: [{ text: SYSTEM_PROMPT }] },
        { role: 'user', parts: [{ text: userPrompt }] }
      ],
      config: {
        responseMimeType: "application/json",
        safetySettings: SAFETY_SETTINGS,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            total_progress: { type: Type.STRING },
            arcs: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  arc_title: { type: Type.STRING },
                  episode_range: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  character_state: { type: Type.STRING },
                  relationships: { type: Type.STRING },
                  major_characters: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                         name: { type: Type.STRING },
                         role: { type: Type.STRING },
                         appearance: { type: Type.STRING },
                         physical_specs: {
                           type: Type.OBJECT,
                           properties: {
                             height: { type: Type.STRING, nullable: true },
                             weight: { type: Type.STRING, nullable: true },
                             measurements: { type: Type.STRING, nullable: true },
                             age: { type: Type.STRING, nullable: true }
                           }
                         },
                         personality_trait: { type: Type.STRING },
                         speech_style_examples: { type: Type.ARRAY, items: { type: Type.STRING } },
                         hidden_mind_state: { type: Type.STRING }
                      },
                      required: ["name", "role", "appearance", "personality_trait", "speech_style_examples", "hidden_mind_state"]
                    }
                  }
                },
                required: ["arc_title", "episode_range", "summary", "character_state", "relationships", "major_characters"]
              }
            }
          },
          required: ["total_progress", "arcs"]
        }
      }
    });

    const text = response.text;
    if (!text) throw new Error("Empty response");
    return JSON.parse(cleanJsonOutput(text)) as PersonaAnalysis;
  } catch (error) {
    console.error("Analysis Error:", error);
    throw error;
  }
};

export const streamChatResponse = async function* (
  systemInstruction: string,
  history: { role: 'user' | 'model'; text: string }[],
  currentMessage: string,
  modelName: string = 'gemini-3-flash-preview'
) {
  const apiKey = process.env.API_KEY;
  if (!apiKey) throw new Error("API Key missing");

  const ai = new GoogleGenAI({ apiKey });
  const chat = ai.chats.create({
    model: modelName,
    config: { systemInstruction, safetySettings: SAFETY_SETTINGS },
    history: history.map(h => ({ role: h.role, parts: [{ text: h.text }] }))
  });

  const result = await chat.sendMessageStream({ message: currentMessage });
  for await (const chunk of result) {
    yield chunk.text || "";
  }
};

export const generateImageTags = async (
  characterName: string,
  appearanceText: string,
  style: 'Anime' | 'Semi-Realistic' | 'Realistic'
): Promise<string> => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) throw new Error("API Key missing");

  const ai = new GoogleGenAI({ apiKey });
  const SYSTEM = `
You are an AI Art Prompt Engineer. Convert the character description into Danbooru-style tags.
Format: (Subject), (Appearance Tags), (Outfit Tags), (Pose/Mood)
Constraints:
- Comma separated.
- No sentences.
- Ignore temporary states (pregnant, injured, blood).
- Focus on Base Look.
Target Style: ${style}
Character: ${characterName}
Description: ${appearanceText}
`;

  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: [{ role: 'user', parts: [{ text: "Generate tags" }] }],
    config: { systemInstruction: SYSTEM, responseMimeType: "text/plain" }
  });

  return response.text || "";
};
