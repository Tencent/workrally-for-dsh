import React, { memo, useId, useRef } from 'react';
import { ChevronRightIcon, CopyIcon, FilmIcon, ImageIcon, InsertIcon, LayersIcon, SlidersIcon, SparklesIcon } from './icons.js';

const modes = [
  { id: 'image', icon: ImageIcon, zh: '图片', en: 'Image',
    hint: ['描述主体、环境和画面风格…', 'Describe the subject, setting and visual style…'],
    lead: ['请用 WorkRally 生成图片', 'Create an image with WorkRally'],
    example: ['一列亮着暖灯的列车驶过山谷高架桥，远方是巨大的珊瑚色星环，青绿色薄雾，复古旅行海报。', 'A warmly lit train crosses a viaduct under a huge coral ringed planet. Teal mist, vintage travel poster.'] },
  { id: 'video', icon: FilmIcon, zh: '视频', en: 'Video',
    hint: ['描述镜头运动、主体动作和节奏…', 'Describe movement, camera direction and pace…'],
    lead: ['请用 WorkRally 生成视频', 'Create a video with WorkRally'],
    example: ['镜头沿山脊缓慢前推，夜行列车从右侧驶入，车窗的暖光掠过桥面，星环从薄雾中浮现。', 'Push slowly over the ridge. A night train enters from the right, amber windows gliding across the bridge as the rings emerge from the mist.'] },
  { id: 'story', icon: LayersIcon, zh: '分镜', en: 'Storyboard',
    hint: ['写下故事梗概、角色和目标时长…', 'Outline your story, characters and target length…'],
    lead: ['请写一份分镜脚本，列出每镜画面、景别、运镜和时长，先不生成素材', 'Write a storyboard with a shot list, framing, camera movement and duration. Do not generate media yet'],
    example: ['15 秒科幻短片。末班列车穿越星环，旅客发现车窗外是三十年前的故乡。', 'A 15-second sci-fi short. The last train crosses a planetary ring. A passenger sees their hometown as it was thirty years ago.'] },
];

// 自绘矢量场景，随插件打包。主面板与右栏可同时显示，渐变 ID 需互不冲突。
const NightTrain = memo(function NightTrain() {
  const id = useId().replace(/:/g, '');
  const paint = name => 'url(#' + id + name + ')';
  return (
    <svg className="wrc-night-train" viewBox="0 0 480 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={id+'sky'} x2="0" y2="1">
          <stop stopColor="#112138"/><stop offset=".42" stopColor="#226476"/><stop offset=".7" stopColor="#a7e2ca"/><stop offset="1" stopColor="#29404f"/>
        </linearGradient>
        <linearGradient id={id+'planet'} x2=".3" y2="1">
          <stop stopColor="#ffe7b4"/><stop offset=".46" stopColor="#ffac77"/><stop offset="1" stopColor="#ea6569"/>
        </linearGradient>
        <pattern id={id+'lights'} width="9" height="6" patternUnits="userSpaceOnUse">
          <path fill="#ffdc91" d="M0 0h6v4H0z"/>
        </pattern>
        <pattern id={id+'arches'} width="52" height="70" patternUnits="userSpaceOnUse">
          <path fill="#112532" d="M0 0h52v70h-4V29a22 22 0 0 0-44 0v41H0z"/>
        </pattern>
      </defs>
      <rect width="480" height="240" fill={paint('sky')} />
      <path stroke="#bdfff6" opacity=".52" d="m136 65 64-27m189 16 73-31M86 108l39-17m90-62 21-9" />
      <path stroke="#fff" strokeLinecap="round" strokeWidth="1.7" d="M172 24h.1m-18 58h.1M237 58h.1M223 13h.1M404 20h.1M346 41h.1M418 84h.1M208 85h.1M369 65h.1M94 23h.1M191 39h.1" />
      <g transform="translate(298 91) rotate(-22)">
        <ellipse rx="136" ry="17" stroke="#ffce95" strokeWidth="3" opacity=".42" fill="none"/>
        <circle r="66" fill={paint('planet')} />
        <path d="M-149 0a149 20 0 0 0 298 0a149 14 0 0 1-298 0" fill="#ffe1ad"/>
        <path d="M-155 0a155 24 0 0 0 310 0M-130 0a130 11 0 0 0 260 0" fill="none" stroke="#ffd89d" opacity=".8"/>
      </g>
      <path fill="#64969a" d="M0 145l119-48 48 30 39-15 25 14 19-9 40 22 44-16 12 5 52-26 82 24v114H0z"/>
      <path fill="#3f8188" d="M0 106l95-32 73 58 20-5 65 30 90-27 27 7 50-36 22 7 38-32v164H0z"/>
      <path fill="#86bfaf" d="M134 148l125 14 108-21-54 23-49 34z"/>
      <path fill="#265364" d="M0 54l80 38 33 4 67 48 26-3 78 43 86-36 37 3 73-37v126H0z"/>
      <path fill="#1b3d4e" d="M0 110l85-20 80 41 41 42 131 47 55-43 88-29v92H0z"/>
      <g transform="translate(117 154) rotate(1.5)">
        <rect width="326" height="70" fill={paint('arches')} />
        <path stroke="#0b1e2a" strokeWidth="3" d="M0 0h326"/>
        <path fill="#203341" d="M102-2q7-12 17-12h117v12z"/>
        <path fill={paint('lights')} d="M116-12h118v5H116z"/>
        <path stroke="#ff8059" strokeWidth="2.5" d="M107-5h129"/>
        <path stroke="#0b1e2a" strokeWidth="3" d="M147-13v11m42-11v11m35-11v11"/>
        <path fill="#ffeab3" d="m105-6-42 3h40z"/>
      </g>
      <path fill="#0e222e" d="M0 90l122 37 36 29 21 5 31 45 58 34H0zM350 240l32-44 27-19 17-28 54-30v121z"/>
      <g fill="#0b1b27">
        {[110,122,136,141,153,160,171,184,384,398,415,431,437,450,466,479].map((x,i) => (
          <path key={x} transform={'translate('+x+' '+(171-Math.abs(x-280)*.33+i%4*6)+') scale('+(0.4+i%5*.17)+')'} d="M0-40 6-18 3-19 10 0 6-1 13 23 8 22 15 44H-15L-8 22-13 23-6-1-10 0-3-19-6-18Z"/>
        ))}
        <path d="M0 112l145 41 57 48 53 39H0zM480 117l-50 34-49 50-30 39h129z"/>
      </g>
    </svg>
  );
});

export function QuickCreate({ lang, draft, onChange, onPlace, onSpecs, specs, hasSession, active, count, onLibrary }) {
  const en = lang === 'en';
  const locale = en ? 1 : 0;
  const field = useRef(null);
  const mode = modes.find(row => row.id === draft.mode);
  const text = draft.text.trim();
  const spec = specs.buildSpecLine(mode.id);
  const submit = () => {
    if (!text) return;
    const body = mode.lead[locale] + (en ? ':\n' : '：\n') + text;
    if (onPlace(body, mode[lang], 'compose', mode.id)) onChange({ ...draft, text: '' });
  };
  return (
    <section className="wrc-start" aria-label={en ? 'Quick create' : '快速创作'}>
      <div className="wrc-start-head">
        <h2>{en ? 'Quick create' : '快速创作'}</h2>
        <button type="button" onClick={onLibrary}>
          {active > 0 && <span><i />{en ? active+' active' : active+' 个任务进行中'}</span>}
          {en ? 'Library' : '片库'} · {count}<ChevronRightIcon />
        </button>
      </div>
      <div className="wrc-compose">
        <div className="wrc-scene"><NightTrain /></div>
        <div className="wrc-compose-body">
          <div className="wrc-compose-modes" role="group" aria-label={en ? 'Creation type' : '创作类型'}>
            {modes.map(({ id, icon: Icon, ...row }) => (
              <button key={id} type="button" aria-pressed={id === mode.id} onClick={() => onChange({ ...draft, mode: id })}>
                <Icon />{row[lang]}
              </button>
            ))}
          </div>
          <div className="wrc-compose-editor">
            <textarea ref={field} rows={2} aria-label={en ? 'Creative brief' : '创作描述'} placeholder={mode.hint[locale]}
              value={draft.text} onChange={e => onChange({ ...draft, text: e.target.value })}
              onKeyDown={e => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  submit();
                }
              }} />
            <div className="wrc-compose-foot">
              {mode.id !== 'story' && (
                <button type="button" className="wrc-params" data-enabled={spec ? '1' : '0'} title={spec || (en ? 'Generation settings' : '默认生成参数')} onClick={onSpecs}>
                  <SlidersIcon />{spec ? (en ? 'Specs on' : '参数已启用') : (en ? 'Specs' : '参数')}
                </button>
              )}
              {!text && <button type="button" className="wrc-example" onClick={() => {
                onChange({ ...draft, text: mode.example[locale] });
                field.current?.focus();
              }}><SparklesIcon />{en ? 'Example' : '试用示例'}</button>}
              <button type="button" className="wrc-compose-submit" onClick={submit} disabled={!text}>
                {hasSession ? <InsertIcon /> : <CopyIcon />}
                {hasSession ? (en ? 'Add to draft' : '写入草稿') : (en ? 'Copy prompt' : '复制提示词')}
              </button>
            </div>
          </div>
          <p>{hasSession
            ? (en ? 'Review and send in DeepSeek. Track progress in Library.' : '在 DeepSeek 确认发送后，可到片库查看进度。')
            : (en ? 'No active chat. Copy your prompt or open a chat first.' : '当前没有打开会话，可以先复制提示词。')}</p>
        </div>
      </div>
    </section>
  );
}
