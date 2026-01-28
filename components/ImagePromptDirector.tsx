
import React, { useState, useMemo } from 'react';
import { PersonaAnalysis } from '../types';
import { generateImageTags } from '../services/geminiService';
import { IconPalette, IconSparkles, IconCopy, IconCheck } from './Icons';

interface ImagePromptDirectorProps {
  projectName: string;
  masterJson: PersonaAnalysis | null;
}

const ImagePromptDirector: React.FC<ImagePromptDirectorProps> = ({ masterJson }) => {
  const [selectedChar, setSelectedChar] = useState('');
  const [style, setStyle] = useState<'Anime' | 'Semi-Realistic' | 'Realistic'>('Anime');
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const characters = useMemo(() => {
    if (!masterJson?.arcs) return [];
    const map = new Map<string, string>();
    masterJson.arcs.forEach(arc => {
      arc.major_characters.forEach(c => {
        if (c.appearance && c.appearance !== '정보 없음') map.set(c.name, c.appearance);
      });
    });
    return Array.from(map.entries()).map(([name, app]) => ({ name, app }));
  }, [masterJson]);

  const handleGenerate = async () => {
    const char = characters.find(c => c.name === selectedChar);
    if (!char) return;
    setLoading(true);
    try {
      const tags = await generateImageTags(char.name, char.app, style);
      let prefix = style === 'Anime' ? 'masterpiece, best quality, anime style, flat color, ' : 'masterpiece, best quality, photorealistic, 8k, ';
      setPrompt(prefix + tags);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = () => {
    navigator.clipboard.writeText(prompt);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!masterJson) {
    return (
      <div className="flex flex-col items-center justify-center h-[500px] text-slate-500 bg-slate-900 border border-slate-800 rounded-2xl animate-fade-in-up">
        <IconPalette />
        <p className="mt-4">분석 데이터가 없습니다.</p>
      </div>
    );
  }

  return (
    <div className="grid lg:grid-cols-12 gap-8 animate-fade-in-up">
       <div className="lg:col-span-4 bg-slate-900 border border-slate-800 rounded-2xl p-6 h-fit shadow-xl">
          <div className="flex items-center gap-2 mb-6 font-bold text-white text-lg"><IconPalette /> 이미지 프롬프트 생성</div>
          
          <div className="space-y-4">
            <div>
              <label className="text-xs font-bold text-slate-400 uppercase block mb-2">Character</label>
              <select 
                className="w-full bg-slate-800 border border-slate-700 rounded-lg p-3 text-white focus:ring-2 focus:ring-pink-500 outline-none"
                value={selectedChar} onChange={e => setSelectedChar(e.target.value)}
              >
                <option value="" disabled>캐릭터 선택</option>
                {characters.map((c, i) => <option key={i} value={c.name}>{c.name}</option>)}
              </select>
            </div>

            <div>
               <label className="text-xs font-bold text-slate-400 uppercase block mb-2">Style</label>
               <div className="grid grid-cols-3 gap-2">
                 {['Anime', 'Semi-Realistic', 'Realistic'].map((s: any) => (
                   <button key={s} onClick={() => setStyle(s)} className={`p-2 text-xs rounded border ${style === s ? 'bg-pink-600 border-pink-500 text-white' : 'bg-slate-800 border-slate-700 text-slate-400'}`}>
                     {s}
                   </button>
                 ))}
               </div>
            </div>

            <button onClick={handleGenerate} disabled={!selectedChar || loading} className="w-full py-4 bg-gradient-to-r from-pink-500 to-rose-600 rounded-xl font-bold text-white shadow-lg disabled:opacity-50 hover:shadow-pink-500/20">
              {loading ? "생성 중..." : "프롬프트 생성"}
            </button>
          </div>
       </div>

       <div className="lg:col-span-8 space-y-4">
         <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl relative">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-bold text-green-400 text-sm flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-green-500"></span> Positive Prompt</h3>
              <button onClick={copyToClipboard} className="text-xs bg-slate-800 hover:bg-slate-700 px-3 py-1 rounded text-slate-300 flex items-center gap-1 border border-slate-700">
                {copied ? <IconCheck /> : <IconCopy />} {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 text-slate-300 font-mono text-sm min-h-[100px] break-words">
               {prompt || <span className="text-slate-600 italic">캐릭터를 선택하고 생성 버튼을 눌러주세요.</span>}
            </div>
         </div>
         
         <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
            <h3 className="font-bold text-red-400 text-sm mb-4 flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-red-500"></span> Negative Prompt</h3>
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 text-slate-500 font-mono text-sm break-words">
              (low quality, worst quality:1.4), (bad anatomy), (inaccurate limb:1.2), bad composition, inaccurate eyes, extra digit, fewer digits, (extra arms:1.2), text, watermark
            </div>
         </div>
       </div>
    </div>
  );
};

export default ImagePromptDirector;
