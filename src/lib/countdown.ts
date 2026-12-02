export type CountdownParts = { days:number; hours:number; minutes:number; seconds:number };
export function getCountdownParts(target:number, now=Date.now()):CountdownParts {
  const total=Math.max(0,Math.floor((target-now)/1000));
  return {days:Math.floor(total/86400),hours:Math.floor((total%86400)/3600),minutes:Math.floor((total%3600)/60),seconds:total%60};
}
