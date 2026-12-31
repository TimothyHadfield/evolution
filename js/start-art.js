// The picture of each game version on the first screen (js/start.js). Original art, drawn here: invented animals in the
// place that version is about. EvoStartArt(version) -> an svg that fills its card. The subject sits in the middle.
(function (root) {
  'use strict';
  const stops = c => c.map((k, i) => `<stop offset="${(i / (c.length - 1)).toFixed(2)}" stop-color="${k}"/>`).join('');
  const down = (id, ...c) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops(c)}</linearGradient>`;
  const across = (id, ...c) => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0">${stops(c)}</linearGradient>`;
  const fill = id => `<path fill="url(#${id})" d="M0 0h200v120H0z"/>`;
  const at = (x, y, s, inner, flip) => `<g transform="translate(${x} ${y}) scale(${(flip ? -1 : 1) * s} ${s})">${inner}</g>`;
  const cloud = (x, y, s, o) => at(x, y, s, `<path d="M0 0c-6 0-7-8 0-9 1-7 11-8 14-2 5-4 12-1 11 5 6 0 6 6 1 6z" fill="#fff" opacity="${o}"/>`);
  // a flat-topped savanna tree
  const acacia = (x, y, s, leaf, dark) => at(x, y, s, `<path d="M-2 0c1-10 1-16-7-25M0-10c2-8 6-11 10-16M-.500-6c1-8 0-14 0-22" fill="none" stroke="#5a3620" stroke-width="2.600" stroke-linecap="round"/><path d="M-26-26c4-9 14-9 18-6 4-8 18-8 21 0 6-3 14 0 14 6-12 3-40 3-53 0z" fill="${leaf}"/><path d="M-26-26c12 3 41 3 53 0-3-2-10-2-14-1-12-2-28-2-39 1z" fill="${dark}"/>`);
  const reeds = (x, y, s, c) => at(x, y, s, `<path d="M0 0c0-9-2-14-5-18M3 0c0-10 1-16 3-22M6 0c1-7 4-11 8-14" fill="none" stroke="${c}" stroke-width="1.800" stroke-linecap="round"/><ellipse cx="5.700" cy="-21" rx="1.700" ry="4.200" fill="#7a4a26"/>`);

  // a long-necked grazer, head to the right, feet on y = 0
  const longNeck = (skin, shade, pale, spot) => `
    <path d="M-3-14h8V0h-7zM10-14h8l-1 14h-6z" fill="${shade}"/>
    <path d="M-60-5c12-1 20-7 27-14 9-11 24-16 36-14 8 1 13 3 18 5 6-9 6-22 12-30 4-6 14-7 18-2l7 4c2 3-1 6-5 6-6 0-9 1-11 6-4 9-2 20-9 29-3 5-7 6-8 8L23 0h-9l-1-12c-9 2-18 2-26 0l1 12h-10l-1-15c-11 3-22 11-37 10z" fill="${skin}"/>
    <path d="M23-20c-14 7-34 9-49 4 4 3 8 4 13 4 8 2 17 2 26 0l12-1c1-2 5-3 8-8 3-4 4-9 5-14-4 8-8 11-15 15z" fill="${pale}" opacity=".6"/>
    <g fill="${spot}" opacity=".75"><ellipse cx="-14" cy="-26" rx="4" ry="2.600"/><ellipse cx="-4" cy="-29" rx="4.500" ry="2.600"/><ellipse cx="7" cy="-28" rx="4" ry="2.400"/><ellipse cx="-24" cy="-19" rx="3.200" ry="2"/><ellipse cx="17" cy="-24" rx="2.600" ry="1.800"/><ellipse cx="29" cy="-37" rx="1.500" ry="2.600"/><ellipse cx="32" cy="-47" rx="1.400" ry="2.400"/></g>
    <circle cx="45.500" cy="-57" r="1.500" fill="#1b1410"/><circle cx="46" cy="-57.500" r=".5" fill="#fff"/><path d="M50-52.500c2 .8 4 .6 6-.4" fill="none" stroke="#1b1410" stroke-width=".7" stroke-linecap="round" opacity=".6"/>`;
  // a low horned one with a frill, head down to the right
  const horned = (skin, shade, frill) => `
    <path d="M-13-8h6V0h-6zM5-8h6V0H5z" fill="${shade}"/>
    <path d="M-34-6c7 0 10-4 13-8 5-9 16-12 25-10 7 1 11 4 13 8l-1 8-4 1 1 7H7l-1-7c-5 1-11 1-16 0l1 7h-7l-1-8c-5 2-10 4-17 2z" fill="${skin}"/>
    <path d="M11-22c5-6 13-4 14 2 1 5-1 10-5 12-6-2-10-8-9-14z" fill="${frill}"/><path d="M13-20c3-3 8-3 9 1" fill="none" stroke="#fff" stroke-width="1" opacity=".5"/>
    <path d="M18-17c6-3 13 0 17 6 2 3 1 6-2 6l-9-1c-5-1-8-6-6-11z" fill="${skin}"/>
    <path d="M22-16c1-5 4-9 9-11-1 5-3 9-5 12zM31-11c2-2 3-4 3-6 2 3 2 5 1 8z" fill="#f6ecd2"/><circle cx="25.500" cy="-11.500" r="1.200" fill="#1b1410"/>`;
  // a crested flier, beak to the right
  const flier = (body, wing, tip, belly) => `
    <path d="M8-3C12-18 20-36 37-49c-2 9-3 15-8 20 1 1-4 5-7 6 0 3-4 7-7 8 0 3-3 8-6 11z" fill="${tip}"/><path d="M8-3C12-18 20-36 37-49 26-34 18-18 15-5z" fill="${wing}" opacity=".55"/>
    <path d="M-26 11C-18 2-6-6 6-8c7-1 11-4 14-8 3-5 10-6 14-3 6 2 13 4 20 8-7 1-13 2-18 1-6 0-8 4-13 9C14 8 0 11-10 10l-20 9z" fill="${body}"/>
    <path d="M-12 9.500C2 10 14 8 23-1c-6 3-12 4-18 4-7 0-12 3-17 6.500z" fill="${belly}"/>
    <path d="M24-18C16-20 10-24 5-30c10 1 18 4 25 10z" fill="#e4573d"/><path d="M36-18.500c6 2 12 4 18 7.500-7 1-13 2-18 1z" fill="#f4b73f"/><path d="M36-13.500l18 2.500" stroke="#8a5a14" stroke-width=".8"/><circle cx="30.500" cy="-15" r="1.700" fill="#fff"/><circle cx="31" cy="-15" r="1" fill="#1b1410"/>
    <path d="M10-5C4-24-14-44-48-52c5 7 6 11 7 16 4 0 7 3 8 7 4 0 7 3 8 7 4 0 7 4 8 8 5 0 8 4 10 9z" fill="${tip}"/><path d="M10-5C4-24-14-44-48-52c14 8 24 16 30 25 6 8 10 15 11 22z" fill="${wing}"/>`;
  const bird = (x, y, s) => at(x, y, s, '<path d="M-9-3c4-3 7-1 9 3 2-4 5-6 9-3-4 0-6 2-9 6-3-4-5-6-9-6z" fill="#1d3b5c" opacity=".7"/>');
  const nest = (x, y, s) => at(x, y, s, '<ellipse cx="-5" cy="-6" rx="4" ry="5.500" fill="#e9f3f7"/><ellipse cx="4" cy="-6.500" rx="4" ry="5.500" fill="#cfe4ec"/><path d="M-15-5c8 4 22 4 30 0-1 6-6 9-15 9s-14-3-15-9z" fill="#8a5f34"/><path d="M-14-3l26 5M-12 1l24-5M-9 3l20-5" stroke="#5e3c1c" stroke-width="1" fill="none"/>');
  // a woolly giant, trunk to the right, feet on y = 0
  const woolly = `
    <path d="M-20-12h9V0h-9zM9-12h9V0H9z" fill="#3f2619"/>
    <path d="M-30-6c-6-16-1-29 13-31 8-1 12-3 17-9 7-8 21-7 25 3 3 7 2 13 3 20 1 8 2 14 6 15 3 0 3-3 2-5l5-1c2 7-1 12-7 12-8 0-12-7-14-14l-4 4 0 12H5l-1-9-3 3-3-4-3 4-3-4-3 3-1 7h-12l1-10-3 4z" fill="#7a4a2c"/>
    <path d="M-28-10c4 3 6-1 8-3 2 4 5 4 8 0 3 4 6 4 9 0 3 4 7 3 9-1 3 3 6 2 8-2l2-3-1-6c-9 5-28 6-43 1z" fill="#5b3420"/>
    <path d="M-20-31c6-4 12-3 17-6 5-3 7-8 13-9-3 5-5 11-11 14-6 2-12 1-19 1zM-28-20c1-4 3-7 6-9-1 4-1 7-1 10z" fill="#a06a42" opacity=".8"/><path d="M8-46c3-5 13-6 16-1-5-1-10 0-16 1z" fill="#a06a42"/>
    <path d="M7-34c5-2 9 1 9 7-1 5-4 8-7 7-4-2-6-10-2-14z" fill="#5b3420"/><circle cx="21.500" cy="-31" r="1.500" fill="#1b1410"/><circle cx="22" cy="-31.500" r=".5" fill="#fff"/>
    <path d="M23-22c1 14 19 20 25 0" fill="none" stroke="#fff4dc" stroke-width="3.800" stroke-linecap="round"/><path d="M23-20c2 11 16 17 23 2" fill="none" stroke="#d9c39a" stroke-width="1.200" stroke-linecap="round"/>`;

  const SCENE = {
    // the watering hole at the end of a hot day
    base: i => `<defs>${down(i, '#e8743f', '#f9b45c', '#ffe3a1')}${down(i + 'w', '#7fd0d6', '#2f8ea6', '#1c5f7c')}</defs>${fill(i)}
      <circle cx="78" cy="42" r="17" fill="#fff4cc"/><circle cx="78" cy="42" r="26" fill="#fff4cc" opacity=".25"/>
      <path d="M0 62l18-14h20l14 11 22-7 26 9 24-13h22l16 12 20-8 18 7v30H0z" fill="#c9705a" opacity=".55"/>
      <path d="M0 66c40-7 80-4 110-2s60-3 90 0v56H0z" fill="#c98a3a"/>${acacia(38, 68, .8, '#5f8a3a', '#44692a')}${acacia(172, 67, .95, '#567f36', '#3c6026')}${acacia(8, 70, 1.05, '#4c7431', '#365823')}
      <path d="M0 73c50-6 150-6 200 0v47H0z" fill="#8c9a3c"/><path d="M0 73c50-6 150-6 200 0v3c-50-5-150-5-200 0z" fill="#b7bd55"/>
      ${at(97, 78, 1.02, longNeck('#4f9a7c', '#2f6a57', '#d9e8b0', '#2f7460'))}${at(52, 82, .72, horned('#c8663f', '#8c3f2a', '#e9a24a'))}
      <path d="M22 92c8-9 40-12 78-12s72 3 80 12c6 10-20 20-80 20s-86-10-78-20z" fill="#6b7a2c"/><path d="M28 93c8-8 38-10 72-10s66 2 74 10c4 8-20 17-74 17s-78-9-72-17z" fill="url(#${i}w)"/><path d="M60 90h22M96 88h34M118 93h26M52 97h30" stroke="#fff" stroke-width="1.200" stroke-linecap="round" opacity=".5"/>
      ${reeds(150, 88, .8, '#3f6a2a')}${reeds(27, 98, .9, '#3f6a2a')}${reeds(166, 96, .95, '#4b7a31')}`,
    // over the nests on the sea cliffs
    flight: i => `<defs>${down(i, '#2f86cf', '#86c8ee', '#e3f4f6')}</defs>${fill(i)}<circle cx="166" cy="18" r="9" fill="#fff6cf"/>${cloud(20, 24, 1, .85)}${cloud(156, 42, 1.1, .85)}${cloud(94, 16, .6, .6)}
      ${bird(146, 26, .6)}${bird(157, 32, .45)}${bird(36, 36, .5)}
      <path d="M0 76h200v44H0z" fill="#2a83a8"/><path d="M0 76h200v3H0z" fill="#8fd4e4"/><path d="M92 84c6-3 10 3 16 0s10 3 16 0M110 92c6-3 10 3 16 0s10 3 16 0" fill="none" stroke="#bfe8f0" stroke-width="1.300" opacity=".7"/>
      <path d="M0 58l30-3 22 4 14 1-4 12 7 14-8 12 6 22H0z" fill="#a9805a"/><path d="M52 59l14 1-4 12 7 14-8 12 6 22H50l-5-26 8-14z" fill="#7d5a3d"/><path d="M0 72l28 3 18-2M0 88l24-2 20 4M0 103l30 2 16-3" stroke="#7d5a3d" stroke-width="1.600" fill="none" opacity=".7"/><path d="M0 60c10-5 22-6 32-5s22 1 35 5c-5 4-12 1-17 3s-10 0-16 2-12-2-18 1-10 0-16 1z" fill="#5da24a"/>
      <path d="M200 50l-26 3-18 6 5 14-8 14 7 14-4 19h44z" fill="#a9805a"/><path d="M174 53l-18 6 5 14-8 14 7 14-4 19h16l4-22-6-14 7-15z" fill="#7d5a3d"/><path d="M200 48c-10-1-34 3-46 11 8 4 12 0 18 2s12-2 28 1z" fill="#5da24a"/>
      ${nest(50, 57, .95)}${at(98, 56, .88, flier('#2b5f8f', '#3f86bd', '#1d4468', '#f3e6c8'))}`,
    // one animal between the ice and the fire
    climate: i => `<defs>${across(i, '#2f74b5', '#8fb7cf', '#f0a45a', '#c9452f')}${across(i + 'g', '#ffffff', '#e4eef2', '#d8b37c', '#8a4a2c')}</defs>${fill(i)}
      <circle cx="152" cy="20" r="9" fill="#ffe08a"/><circle cx="152" cy="20" r="14" fill="#ffe08a" opacity=".3"/>
      <path d="M-4 74l16-34 10 12 14-28 12 20 8-9 20 39z" fill="#cfe6f4"/><path d="M36 24l12 20 8-9 20 39H50l-6-24z" fill="#8fb9d6"/><path d="M36 24l6 10-5 6-4-3-5 4zM12 40l5 6-5 5-4-3z" fill="#fff"/>
      <path d="M118 74l30-37h14l34 37z" fill="#6a2f2c"/><path d="M155 37h7l34 37h-32z" fill="#4c2023"/><path d="M147 38h16l-5 7 3 9-6-5-2 14-4-15-6 3z" fill="#ff9d3a"/><path d="M150 38h9l-4 6z" fill="#ffe08a"/>
      <path d="M152 34c-6-2-6-9 0-10 1-7 11-7 13-1 7-2 11 5 6 9 4 4-2 7-6 4-4 3-11 2-13-2z" fill="#5b3f49" opacity=".55"/>
      <path d="M0 74c40-5 70-3 100-2s70-2 100 2v46H0z" fill="url(#${i}g)"/><path d="M136 84l12 4 8-3 14 6M150 96l16 4 12-3M124 80l8 2" stroke="#7a3a22" stroke-width="1.300" fill="none" opacity=".6"/>
      ${at(91, 82, 1.08, woolly)}
      <g fill="#fff"><circle cx="14" cy="18" r="1.500"/><circle cx="28" cy="32" r="1.100"/><circle cx="46" cy="14" r="1.500"/><circle cx="62" cy="26" r="1.200"/><circle cx="70" cy="10" r="1"/><circle cx="80" cy="20" r="1.300"/><circle cx="54" cy="40" r="1.200"/><circle cx="20" cy="54" r="1.200"/><circle cx="66" cy="50" r="1.400"/><circle cx="8" cy="40" r="1"/></g>
      <g fill="#ffd27a"><circle cx="136" cy="32" r="1.100"/><circle cx="142" cy="46" r=".9"/><circle cx="174" cy="42" r="1.100"/><circle cx="130" cy="54" r=".9"/><circle cx="182" cy="26" r="1"/></g>`,
  };
  root.EvoStartArt = v => root.START.svg((SCENE[v] || SCENE.base)('evo-' + v));
})(window);
