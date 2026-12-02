/* Translation helpers: t() in the visitor's language, t2() in another, item names. */
import { S } from './state.js';
import { STR } from './strings.js';
import { tr } from '../common.js';

export const t = (k, vars = {}) => Object.entries(vars).reduce((s, [a, b]) => s.replace('{' + a + '}', b), tr(STR[k], S.lang));
export const t2 = (k, l, vars = {}) => Object.entries(vars).reduce((s, [a, b]) => s.replace('{' + a + '}', b), tr(STR[k], l));
export const otherLang = () => S.lang === 'th' ? 'en' : 'th';
export const iname = (item, l = S.lang) => tr(S.cfg.items[item]?.name, l);
