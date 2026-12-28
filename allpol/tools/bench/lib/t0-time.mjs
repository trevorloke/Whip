import { career, summary } from './bench.mjs';
const t=Date.now(); const rs=[]; for (let s=221;s<=224;s++) rs.push(career(s,'ahead')); console.log(summary(rs), (Date.now()-t)/4000,'s a career');
