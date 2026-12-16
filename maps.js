// 맵 자료. 그림은 assets/<이름>/ 에 있고, 여기에는 색·안개·놓을 것만 적는다
// sky: [밝기, 진하기, 지평선 안개 세기], fog: 먼 곳의 색, haze: 안개 짙기
// road: 길바닥 그림, sea: 길이 다리이고 옆은 바다, piles: 길에 놓을 것(things.js), wall: 마지막 쾅 벽 [쌓는 것, 앞줄], dust: 먼지 색
export const MAPS = {
  meadow: { name: '들판', icon: '🌼', road: 'road', trees: true, grass: true, clouds: 70, sky: [1.5, 1.3, .9], fog: [.46, .66, .98], haze: .00014, horizon: .1,
    piles: ['boxes', 'bales', 'drums', 'pins', 'cones', 'tower'], wall: ['box', 'drum'] },
  sea: { name: '바다', icon: '🏝️', road: 'road', trees: true, grass: true, clouds: 60, sky: [1.25, 1.12, .75], fog: [.5, .74, .98], haze: .00007, horizon: .07, sea: true, clear: .42, water: [.006, .1, .15], dust: [.75, .9, .95],
    piles: ['ducks', 'balls', 'ducks', 'boxes', 'drums', 'balls'], wall: ['box', 'duck'] },
  mud: { name: '진흙', icon: '🚜', road: 'dirt', curb: false, railColor: 0x5d4128, railMetal: 0, trees: true, grass: true, clouds: 46, sky: [1.3, 1.7, .7], fog: [.5, .62, .78], haze: .00012, horizon: .1, tint: [1.14, 1.03, .9], treeTint: [1.12, 1.16, .9], wet: 1, surface: 'mud', dust: [.17, .1, .05], roadDust: true,
    piles: ['tyres', 'bales', 'drums', 'tyres', 'tower', 'boxes'], wall: ['box', 'tyre'] },
  city: { name: '도시', icon: '🌆', road: 'road', city: true, trees: true, clouds: 34, sky: [1.05, 1.75, .8], env: 1.9, fog: [1, .56, .34], haze: .00024, horizon: .26, wet: .75, shade: [.4, .42, .52], dust: [.5, .46, .42],
    piles: ['cones', 'boxes', 'drums', 'cones', 'pins', 'tower'], wall: ['box', 'cone'] },
  snow: { name: '눈 산', icon: '⛄', road: 'snowroad', trees: true, clouds: 54, sky: [1.3, 1.15, .85], fog: [.62, .78, 1], haze: .00012, horizon: .1, grit: .16, snowfall: 900, shade: [.5, .58, .74], water: [.02, .12, .17], dust: [.86, .91, .98], roadDust: true,
    piles: ['snowmen', 'ice', 'snowmen', 'pins', 'balls', 'ice'], wall: ['ice', 'snowman'] },
  moon: { name: '달나라', icon: '🌙', road: 'moonroad', curb: false, base: true, earth: [.42, .36, 46], clouds: 0, sky: [1.5, 1.2, 0], env: 1.1, fog: [.012, .014, .022], haze: .00002, horizon: .02, grit: .55, shade: [.1, .105, .13], dust: [.42, .41, .4], roadDust: true,
    piles: ['rockets', 'rocks', 'rockets', 'drums', 'balls', 'rocks'], wall: ['box', 'toy'] },
};
