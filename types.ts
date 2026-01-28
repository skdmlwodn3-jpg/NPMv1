
export interface PhysicalSpecs {
  height: string | null;
  weight: string | null;
  measurements: string | null;
  age: string | null;
}

export interface CharacterDetail {
  name: string;
  role: string;
  appearance: string; // "정보 없음" if not found
  physical_specs: PhysicalSpecs; // New field for numerical data
  personality_trait: string;
  speech_style_examples: string[];
  hidden_mind_state: string;
}

export interface ArcDetail {
  arc_title: string;
  episode_range: string; // e.g., "Ep.1 ~ Ep.5"
  summary: string;
  character_state: string;
  relationships: string;
  major_characters: CharacterDetail[];
}

export interface PersonaAnalysis {
  total_progress: string;
  arcs: ArcDetail[];
}

export interface ProcessingFile {
  file: File;
  status: 'PENDING' | 'PROCESSING' | 'DONE' | 'ERROR';
}

export enum AnalysisStatus {
  IDLE = 'IDLE',
  PROCESSING = 'PROCESSING',
  SUCCESS = 'SUCCESS',
  ERROR = 'ERROR'
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
}

export interface GeneratorState {
  status: AnalysisStatus;
  files: ProcessingFile[];
  result: PersonaAnalysis | null;
  error: string | null;
  currentFileIndex: number;
}

export interface Project {
  id: string;
  name: string;
  createdAt: number;
  generatorState: GeneratorState;
  directorSession: ChatMessage[];
}
