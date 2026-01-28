
import React, { useState, useRef, useCallback, useMemo } from 'react';
import { analyzeNovelChunk } from '../services/geminiService';
import { AnalysisStatus, GeneratorState, CharacterDetail, ArcDetail } from '../types';
import ChatPreview from './ChatPreview';
import { IconUpload, IconSparkles, IconCode, IconDownload, IconFile, IconUser, IconMessage, IconCopy } from './Icons';

interface PersonaGeneratorProps {
  projectName: string;
  data: GeneratorState;
  onUpdate: (newData: Partial<GeneratorState>) => void;
}

const PersonaGenerator: React.FC<PersonaGeneratorProps> = ({ projectName, data, onUpdate }) => {
  const [viewMode, setViewMode] = useState<'visual' | 'json'>('visual');
  const [resultTab, setResultTab] = useState<'characters' | 'chat'>('characters');
  const [expandedChar, setExpandedChar] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Group characters for timeline view
  const groupedCharacters = useMemo(() => {
    if (!data.result?.arcs) return [];
    const groups: Record<string, { latest: CharacterDetail, history: { arcTitle: string, detail: CharacterDetail }[] }> = {};
    
    data.result.arcs.forEach(arc => {
      arc.major_characters.forEach(char => {
        if (!groups[char.name]) groups[char.name] = { latest: char, history: [] };
        groups[char.name].history.push({ arcTitle: arc.arc_title, detail: char });
        groups[char.name].latest = char;
      });
    });
    return Object.entries(groups).map(([name, d]) => ({ name, ...d }));
  }, [data.result?.arcs]);

  const handleStartAnalysis = async () => {
    if (data.files.length === 0) return;
    onUpdate({ status: AnalysisStatus.PROCESSING, error: null });

    let currentFiles = [...data.files];
    let startIndex = currentFiles.findIndex(f => f.status !== 'DONE');
    if (startIndex === -1) startIndex = 0;
    
    onUpdate({ currentFileIndex: startIndex });
    let accumulatedArcs: ArcDetail[] = startIndex === 0 ? [] : (data.result?.arcs || []);

    try {
      for (let i = startIndex; i < currentFiles.length; i++) {
        onUpdate({ 
          currentFileIndex: i,
          files: currentFiles.map((f, idx) => idx === i ? { ...f, status: 'PROCESSING' } : f)
        });

        const text = await currentFiles[i].file.text();
        const lastArc = accumulatedArcs.length > 0 ? accumulatedArcs[accumulatedArcs.length - 1] : null;
        const analysis = await analyzeNovelChunk(text, lastArc);
        
        if (analysis.arcs && analysis.arcs.length > 0) {
          accumulatedArcs = [...accumulatedArcs, ...analysis.arcs];
        }

        currentFiles[i] = { ...currentFiles[i], status: 'DONE' };
        onUpdate({ 
          result: { total_progress: analysis.total_progress, arcs: accumulatedArcs },
          files: [...currentFiles]
        });
      }
      onUpdate({ status: AnalysisStatus.SUCCESS });
    } catch (err: any) {
      const failedIndex = currentFiles.findIndex(f => f.status === 'PROCESSING');
      if (failedIndex !== -1) currentFiles[failedIndex] = { ...currentFiles[failedIndex], status: 'ERROR' };
      onUpdate({ status: AnalysisStatus.ERROR, error: err.message, files: [...currentFiles] });
    }
  };

  const handleReset = () => {
    onUpdate({ files: [], result: null, status: AnalysisStatus.IDLE, currentFileIndex: -1, error: null });
  };

  const handleDownloadJson = () => {
    if (!data.result) return;
    const blob = new Blob([JSON.stringify(data.result, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${projectName.replace(/\s+/g, '_')}_Master_Persona.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const latestArc = data.result?.arcs[data.result.arcs.length - 1];

  // Helper to render physical specs
  const renderPhysicalSpecs = (specs: CharacterDetail['physical_specs']) => {
    if (!specs) return null;
    const hasData = specs.height || specs.weight || specs.age || specs.measurements;
    if (!hasData) return null;

    return (
      <div className="flex flex-wrap gap-2 mb-2">
        {specs.height && <span className="text-[10px] bg-indigo-900/50 text-indigo-200 px-2 py-1 rounded border border-indigo-500/30">📏 {specs.height}</span>}
        {specs.weight && <span className="text-[10px] bg-indigo-900/50 text-indigo-200 px-2 py-1 rounded border border-indigo-500/30">⚖️ {specs.weight}</span>}
        {specs.age && <span className="text-[10px] bg-indigo-900/50 text-indigo-200 px-2 py-1 rounded border border-indigo-500/30">🎂 {specs.age}</span>}
        {specs.measurements && specs.measurements !== "정보 없음" && <span className="text-[10px] bg-indigo-900/50 text-indigo-200 px-2 py-1 rounded border border-indigo-500/30">📐 {specs.measurements}</span>}
      </div>
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 animate-fade-in-up">
      {/* LEFT PANEL: Files & Control */}
      <div className="lg:col-span-4 space-y-6">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-bold text-white flex items-center gap-2"><IconSparkles /> 분석 컨트롤 패널</h2>
            {data.files.length > 0 && data.status === AnalysisStatus.IDLE && (
              <button onClick={handleReset} className="text-xs text-red-400 hover:text-red-300 underline">Reset</button>
            )}
          </div>

          {/* File Status List */}
          <div className="space-y-2 max-h-[300px] overflow-y-auto custom-scrollbar mb-6">
             {data.files.length === 0 && <div className="text-slate-500 text-sm text-center py-4">파일 분할기에서 데이터를 로드하세요.</div>}
             {data.files.map((f, i) => (
               <div key={i} className={`flex justify-between items-center p-2 rounded text-xs border ${
                 f.status === 'PROCESSING' ? 'bg-indigo-900/20 border-indigo-500/50' : 
                 f.status === 'DONE' ? 'bg-green-900/10 border-green-500/30' : 
                 'bg-slate-800 border-slate-700'
               }`}>
                 <span className="truncate w-2/3 text-slate-300">{f.file.name}</span>
                 <span className={`px-2 py-0.5 rounded font-bold ${
                   f.status === 'PROCESSING' ? 'text-indigo-300' : 
                   f.status === 'DONE' ? 'text-green-400' : 'text-slate-500'
                 }`}>{f.status}</span>
               </div>
             ))}
          </div>

          <button
            onClick={handleStartAnalysis}
            disabled={data.status === AnalysisStatus.PROCESSING || data.files.length === 0 || data.status === AnalysisStatus.SUCCESS}
            className={`w-full py-3 rounded-xl font-bold text-white shadow-lg transition-all 
              ${data.status === AnalysisStatus.PROCESSING || data.files.length === 0 || data.status === AnalysisStatus.SUCCESS
                ? 'bg-slate-800 opacity-50 cursor-not-allowed' 
                : 'bg-gradient-to-r from-indigo-600 to-purple-600 hover:scale-[1.02]'}`}
          >
             {data.status === AnalysisStatus.PROCESSING ? `분석 중 (${data.currentFileIndex + 1}/${data.files.length})` : 
              data.status === AnalysisStatus.SUCCESS ? "분석 완료" : "스토리 분석 시작"}
          </button>
          {data.error && <p className="text-xs text-red-400 mt-2">{data.error}</p>}
        </div>
      </div>

      {/* RIGHT PANEL: Results */}
      <div className="lg:col-span-8 space-y-6">
        {data.result ? (
          <>
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex justify-between items-center">
               <div>
                 <h2 className="text-xl font-bold text-white">분석 결과 리포트</h2>
                 <p className="text-xs text-indigo-400 mt-1">
                   진행도: {data.result.total_progress} | 에피소드: {data.result.arcs.length}개
                 </p>
               </div>
               <div className="flex gap-2">
                 <button onClick={() => setViewMode('visual')} className={`p-2 rounded ${viewMode === 'visual' ? 'bg-slate-700 text-white' : 'text-slate-500 hover:bg-slate-800'}`}><IconSparkles /></button>
                 <button onClick={() => setViewMode('json')} className={`p-2 rounded ${viewMode === 'json' ? 'bg-slate-700 text-white' : 'text-slate-500 hover:bg-slate-800'}`}><IconCode /></button>
                 <button onClick={handleDownloadJson} className="px-3 py-1 bg-indigo-600 rounded text-xs font-bold text-white flex items-center gap-1"><IconDownload /> JSON</button>
               </div>
            </div>

            {viewMode === 'visual' ? (
              <div className="space-y-6">
                {/* Character / Chat Tabs */}
                <div className="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden">
                  <div className="flex border-b border-slate-800">
                    <button onClick={() => setResultTab('characters')} className={`flex-1 py-3 text-sm font-bold ${resultTab === 'characters' ? 'bg-slate-800 text-white border-b-2 border-indigo-500' : 'text-slate-500'}`}>
                      <IconUser /> 캐릭터 분석
                    </button>
                    <button onClick={() => setResultTab('chat')} className={`flex-1 py-3 text-sm font-bold ${resultTab === 'chat' ? 'bg-slate-800 text-white border-b-2 border-indigo-500' : 'text-slate-500'}`}>
                      <IconMessage /> 페르소나 테스트
                    </button>
                  </div>

                  <div className="p-6">
                    {resultTab === 'characters' && (
                      <div className="space-y-4">
                        {groupedCharacters.map((group, i) => (
                          <div key={i} className="bg-slate-950 border border-slate-800 rounded-lg overflow-hidden">
                            <button onClick={() => setExpandedChar(expandedChar === group.name ? null : group.name)} className="w-full flex items-center justify-between p-4 hover:bg-slate-900">
                              <div className="flex items-center gap-4">
                                <div className="w-10 h-10 rounded-full bg-indigo-900/50 flex items-center justify-center text-indigo-400 font-bold border border-indigo-500/20">{group.name[0]}</div>
                                <div className="text-left">
                                  <div className="flex items-center gap-2">
                                     <span className="font-bold text-white">{group.name}</span>
                                     <span className="text-[10px] bg-slate-800 text-slate-400 px-1.5 rounded">{group.latest.role}</span>
                                  </div>
                                  <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{group.latest.personality_trait}</p>
                                </div>
                              </div>
                              <span className="text-slate-500 text-xl">{expandedChar === group.name ? '−' : '+'}</span>
                            </button>
                            {expandedChar === group.name && (
                              <div className="p-4 border-t border-slate-800 bg-slate-900/30 space-y-4">
                                <div>
                                   <h4 className="text-xs font-bold text-indigo-400 mb-2">📍 최신 상태 ({latestArc?.arc_title})</h4>
                                   
                                   {/* Physical Specs Section */}
                                   <div className="mb-3">
                                     <h5 className="text-[10px] uppercase text-slate-500 font-bold mb-1">신체 스펙 (Physical Specs)</h5>
                                     {renderPhysicalSpecs(group.latest.physical_specs) || <span className="text-xs text-slate-600">정보 없음</span>}
                                   </div>

                                   <div className="grid md:grid-cols-2 gap-4">
                                     <div>
                                        <h5 className="text-[10px] uppercase text-slate-500 font-bold mb-1">외형 (Base Look)</h5>
                                        <p className="text-sm text-slate-300">{group.latest.appearance}</p>
                                     </div>
                                     <div>
                                        <h5 className="text-[10px] uppercase text-slate-500 font-bold mb-1">속마음</h5>
                                        <p className="text-sm text-slate-300">{group.latest.hidden_mind_state}</p>
                                     </div>
                                   </div>
                                </div>
                                <div>
                                  <h4 className="text-xs font-bold text-slate-400 mb-2">⏳ 변천사 (History)</h4>
                                  <ul className="space-y-2 text-xs border-l-2 border-slate-800 pl-3">
                                    {group.history.map((h, hi) => (
                                      <li key={hi}>
                                        <span className="text-indigo-300 font-mono block">{h.arcTitle}</span>
                                        <span className="text-slate-400">{h.detail.personality_trait}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    {resultTab === 'chat' && (
                       <ChatPreview 
                         systemInstruction={`## Role: ${latestArc?.major_characters[0]?.name}\n## Context: ${latestArc?.summary}\n## State: ${latestArc?.character_state}`} 
                         arcTitle={latestArc?.arc_title || 'N/A'} 
                       />
                    )}
                  </div>
                </div>

                {/* Arcs List */}
                <div className="space-y-4">
                   <h3 className="font-bold text-white px-2 border-l-4 border-indigo-500">에피소드 타임라인</h3>
                   {data.result.arcs.map((arc, idx) => (
                     <div key={idx} className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-lg">
                        <div className="flex items-start justify-between mb-4">
                           <div>
                              <div className="flex items-center gap-2 mb-1">
                                 <span className="text-xs font-bold text-slate-500">ARC {idx + 1}</span>
                                 {arc.episode_range && (
                                   <span className="text-[10px] bg-indigo-900/30 text-indigo-300 px-2 py-0.5 rounded border border-indigo-500/20 font-mono">
                                     {arc.episode_range}
                                   </span>
                                 )}
                              </div>
                              <h3 className="text-lg font-bold text-indigo-100">{arc.arc_title}</h3>
                           </div>
                        </div>
                        <div className="grid md:grid-cols-2 gap-6 text-sm">
                           <div>
                              <h4 className="text-[10px] uppercase text-slate-500 font-bold mb-1">줄거리</h4>
                              <p className="text-slate-300 bg-slate-950/30 p-2 rounded">{arc.summary}</p>
                           </div>
                           <div>
                              <h4 className="text-[10px] uppercase text-slate-500 font-bold mb-1">관계 변화</h4>
                              <p className="text-slate-300 bg-slate-950/30 p-2 rounded">{arc.relationships}</p>
                           </div>
                        </div>
                     </div>
                   ))}
                </div>
              </div>
            ) : (
              <pre className="bg-slate-900 border border-slate-800 rounded-xl p-6 text-green-400 font-mono text-xs overflow-auto h-[600px]">
                {JSON.stringify(data.result, null, 2)}
              </pre>
            )}
          </>
        ) : (
           <div className="h-full flex flex-col items-center justify-center text-slate-500 min-h-[400px] border-2 border-dashed border-slate-800 rounded-2xl bg-slate-900/30">
              <IconSparkles />
              <p className="mt-4">분석할 데이터를 로드하고 시작해주세요.</p>
           </div>
        )}
      </div>
    </div>
  );
};

export default PersonaGenerator;
