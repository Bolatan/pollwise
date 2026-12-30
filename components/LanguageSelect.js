import {availableLanguages,LANGUAGES} from '../lib/translations';
export default function LanguageSelect({questions,language,onChange}){
 const options=availableLanguages(questions);if(options.length<2)return null;
 return <label className="field"><span className="field-label">Question language</span><select value={language} onChange={e=>onChange(e.target.value)}>{options.map(lang=><option value={lang} key={lang}>{LANGUAGES[lang]||'English / original'}</option>)}</select></label>;
}
