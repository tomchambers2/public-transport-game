import { GameState } from '../transport/types';

export interface PoliticalEvent {
  id: string;
  title: string;
  description: string;
  source: string; // Which council/body
  choices: EventChoice[];
  condition?: (state: GameState) => boolean;
  minMonth: number;
}

export interface EventChoice {
  text: string;
  effects: (state: GameState) => void;
  resultText: string;
}

export const POLITICAL_EVENTS: PoliticalEvent[] = [
  {
    id: 'congestion_charge',
    title: 'Congestion Charge Debate',
    description: 'Bristol City Council is debating introducing a congestion charge in the city centre. This could boost bus ridership but anger drivers.',
    source: 'Bristol City Council',
    minMonth: 3,
    choices: [
      {
        text: 'Support the charge',
        effects: (state) => {
          state.approvals.bristolCouncil += 10;
          state.approvals.northSomerset -= 15;
          // Boost passenger demand (handled by caller)
        },
        resultText: 'The congestion charge passes! Bus ridership up 20%, but commuters from North Somerset are furious.',
      },
      {
        text: 'Oppose the charge',
        effects: (state) => {
          state.approvals.bristolCouncil -= 5;
          state.approvals.northSomerset += 5;
        },
        resultText: 'The congestion charge is defeated. Traffic remains heavy but suburban councils are relieved.',
      },
    ],
  },
  {
    id: 'weca_funding',
    title: 'WECA Transport Fund',
    description: 'The West of England Combined Authority announces a major transport infrastructure fund. You could apply for tram development or bus network expansion.',
    source: 'WECA',
    minMonth: 6,
    choices: [
      {
        text: 'Apply for tram funding (£2M grant)',
        effects: (state) => {
          if (state.approvals.weca >= 50) {
            state.money += 2000000;
            state.approvals.weca += 5;
          } else {
            state.approvals.weca -= 5;
          }
        },
        resultText: 'Your tram funding application is reviewed by WECA...',
      },
      {
        text: 'Apply for bus expansion (£500K grant)',
        effects: (state) => {
          state.money += 500000;
          state.approvals.weca += 3;
        },
        resultText: 'WECA approves your bus expansion grant. £500K added to your budget.',
      },
    ],
  },
  {
    id: 'clifton_nimbys',
    title: 'Clifton Residents Oppose Tram',
    description: 'Wealthy Clifton residents have launched a campaign against the proposed tram line through their neighbourhood, citing noise and visual impact.',
    source: 'Public',
    minMonth: 8,
    choices: [
      {
        text: 'Fight the opposition (costs £100K in consultation)',
        effects: (state) => {
          state.money -= 100000;
          state.approvals.bristolCouncil += 8;
          // Tram can proceed through Clifton
        },
        resultText: 'After an extensive public consultation, the tram route through Clifton is approved. The NIMBYs are not happy.',
      },
      {
        text: 'Reroute around Clifton',
        effects: (state) => {
          state.approvals.bristolCouncil -= 3;
          state.approvals.northSomerset += 5;
        },
        resultText: 'The tram will bypass Clifton via a longer route. Cheaper politically but less useful.',
      },
    ],
  },
  {
    id: 'first_bus_pullout',
    title: 'First Bus Threatens Route Cuts',
    description: 'First Bus announces it will cut several unprofitable routes in south Bristol, leaving communities without service.',
    source: 'First Bus',
    minMonth: 2,
    choices: [
      {
        text: 'Take over the routes (costs £200K)',
        effects: (state) => {
          state.money -= 200000;
          state.approvals.bristolCouncil += 15;
          state.approvals.weca += 5;
        },
        resultText: 'You take over the abandoned routes. South Bristol is grateful, and your reputation soars.',
      },
      {
        text: 'Let them go',
        effects: (state) => {
          state.approvals.bristolCouncil -= 10;
        },
        resultText: 'Several communities lose their bus service. Bristol Council is disappointed.',
      },
    ],
  },
  {
    id: 'temple_quarter',
    title: 'Temple Quarter Development',
    description: 'A massive mixed-use development is approved near Temple Meads, bringing thousands of new residents and workers to the area.',
    source: 'Bristol City Council',
    minMonth: 4,
    choices: [
      {
        text: 'Expand service to Temple Quarter',
        effects: (state) => {
          state.approvals.bristolCouncil += 10;
          state.money -= 50000;
        },
        resultText: 'Your expanded service captures the new demand from Temple Quarter. Passenger numbers surge!',
      },
      {
        text: 'Wait and see',
        effects: (state) => {
          state.approvals.bristolCouncil -= 5;
        },
        resultText: 'Without good public transport, most Temple Quarter residents drive. A missed opportunity.',
      },
    ],
  },
  {
    id: 'clean_air_zone',
    title: 'Clean Air Zone Introduced',
    description: 'Bristol introduces a Clean Air Zone in the city centre. Older, polluting buses will face daily charges.',
    source: 'Bristol City Council',
    minMonth: 5,
    choices: [
      {
        text: 'Upgrade fleet to electric (costs £300K)',
        effects: (state) => {
          state.money -= 300000;
          state.approvals.bristolCouncil += 15;
          state.approvals.weca += 10;
        },
        resultText: 'Your shiny new electric buses are a hit! Council approval soars and running costs drop.',
      },
      {
        text: 'Pay the daily charges',
        effects: (state) => {
          state.money -= 5000; // ongoing cost
          state.approvals.bristolCouncil -= 5;
        },
        resultText: 'The daily charges eat into your profits. Bristol Council is unimpressed with your lack of green ambition.',
      },
    ],
  },
  {
    id: 'university_term',
    title: 'University Term Begins',
    description: '50,000 students return to Bristol and UWE. Demand for transport between student areas and campuses surges.',
    source: 'Bristol University / UWE',
    minMonth: 1,
    choices: [
      {
        text: 'Add extra services on student routes',
        effects: (state) => {
          state.money -= 30000;
          state.approvals.bristolCouncil += 5;
        },
        resultText: 'Students love the extra buses! Social media is buzzing with positive reviews.',
      },
      {
        text: 'Maintain current timetable',
        effects: (state) => {
          state.approvals.bristolCouncil -= 3;
        },
        resultText: 'Overcrowded buses and long waits leave students frustrated. #BristolBusFail trends locally.',
      },
    ],
  },
  {
    id: 'north_somerset_expansion',
    title: 'North Somerset Cooperation Offer',
    description: 'North Somerset Council offers to co-fund a new bus corridor connecting Nailsea and Clevedon to Bristol city centre.',
    source: 'North Somerset Council',
    minMonth: 7,
    choices: [
      {
        text: 'Accept partnership (costs £150K, they match)',
        effects: (state) => {
          state.money -= 150000;
          state.approvals.northSomerset += 20;
          state.approvals.weca += 5;
        },
        resultText: 'The new cross-boundary route is a success! North Somerset residents finally have a viable alternative to driving.',
      },
      {
        text: 'Decline - focus on Bristol first',
        effects: (state) => {
          state.approvals.northSomerset -= 15;
        },
        resultText: 'North Somerset is offended. Cross-boundary cooperation becomes more difficult.',
      },
    ],
  },
  {
    id: 'ashton_gate_matchday',
    title: 'Ashton Gate Matchday Chaos',
    description: 'Bristol City FC have a home game and the usual traffic chaos ensues around Ashton Gate. Fans are demanding better public transport access.',
    source: 'Bristol City FC / Public',
    minMonth: 1,
    choices: [
      {
        text: 'Run matchday shuttle service (costs £10K)',
        effects: (state) => {
          state.money -= 10000;
          state.approvals.bristolCouncil += 5;
        },
        resultText: 'The matchday shuttle is packed! Fans love it and traffic around the ground improves noticeably.',
      },
      {
        text: 'Not our problem',
        effects: (state) => {
          state.approvals.bristolCouncil -= 3;
        },
        resultText: 'Traffic gridlock causes delays across south Bristol. Your buses are stuck too.',
      },
    ],
  },
  {
    id: 'harbour_festival',
    title: 'Bristol Harbour Festival',
    description: 'The annual Harbour Festival brings 250,000 visitors to the city centre over a weekend. This is a huge opportunity for your network.',
    source: 'Bristol City Council',
    minMonth: 7,
    choices: [
      {
        text: 'Run a festival shuttle network (costs £25K)',
        effects: (state) => {
          state.money -= 25000;
          state.money += 80000; // Revenue from shuttles
          state.approvals.bristolCouncil += 8;
        },
        resultText: 'Your festival shuttles are a massive hit! £80K in fare revenue and great publicity.',
      },
      {
        text: 'Normal service only',
        effects: (state) => {
          state.approvals.bristolCouncil -= 5;
        },
        resultText: 'Packed buses, angry passengers, and terrible reviews. The council takes note.',
      },
    ],
  },
];

export function getAvailableEvents(state: GameState): PoliticalEvent[] {
  const totalMonths = (state.year - 2024) * 12 + state.month;
  return POLITICAL_EVENTS.filter(event => {
    if (state.activeEvents.includes(event.id)) return false;
    if (totalMonths < event.minMonth) return false;
    if (event.condition && !event.condition(state)) return false;
    return true;
  });
}

export function triggerRandomEvent(state: GameState): PoliticalEvent | null {
  const available = getAvailableEvents(state);
  if (available.length === 0) return null;

  // 30% chance of event each month
  if (Math.random() > 0.3) return null;

  const event = available[Math.floor(Math.random() * available.length)];
  state.activeEvents.push(event.id);
  return event;
}
