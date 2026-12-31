  // The welcome examples are local to this screen. They never use the operator's
  // account, event state, speakers or field connections.
  const welcomeIcons = {
    play: '<path d="m3 15 6-11h6l6 11M6 11h12M8 16l4-6 4 6M3 20h18"/>',
    event: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18m-13 5 3 2 5-4"/>',
    live: '<rect x="2" y="4" width="20" height="14" rx="2"/><path d="M8 21h8m-4-3v3m-6-10h2l2-4 4 8 2-4h2"/>',
    arrow: '<path d="M3 12h17m-6-6 6 6-6 6"/>',
    vote: '<path d="M4 20v-6M10 20V4m6 16V9m5 11H2"/>',
    check: '<path d="m5 12 5 5L20 7"/>',
    reset: '<path d="M3 5v6h6M3 11a9 9 0 1 1 2 7"/>',
    external: '<path d="M5 19 18 6M6 6h12v12"/>'
  };
  function welcomeIcon(key) {
    return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round">${welcomeIcons[key]}</svg>`;
  }

  const welcomeTopics = [
    ['play', 'Open play', 'Bring players', 'to your field.', 'Get on the Game Time map. Post open play hours and poll local players.'],
    ['event', 'Events', 'From signup', 'to first match.', 'Collect team rosters and turn registrations into a match schedule.'],
    ['live', 'Live scoring', 'Run game day', 'on your phone.', 'Show live scores in the pits. Run the clock and play announcements.']
  ];

  function welcomePoll() {
    return `<div class="fw-panel" data-example="play">
      <div class="fw-caption">${welcomeIcon('vote')} Community poll <span>Demo</span></div>
      <h2>Which day can you play?</h2>
      <div class="fw-choices">${['Saturday', 'Sunday'].map((day,i) =>
        `<button type="button" data-vote="${i}" aria-pressed="false"><span class="fw-mark">${welcomeIcon('check')}</span>${day}<b></b></button>`).join('')}</div>
      <p class="fw-hint" aria-live="polite" data-tally></p>
    </div>`;
  }

  function welcomeDraw() {
    return `<div class="fw-panel" data-example="event" hidden>
      <div class="fw-caption">${welcomeIcon('event')} Tournament <span>Demo</span></div>
      <h2>Saturday 3v3 Cup</h2>
      <div aria-live="polite">
        <div class="fw-teams">
          <p>4 of 4 teams registered</p>
          <div><span>Wolves</span><span>Hawks</span><span>Storm</span><span>Rebels</span></div>
        </div>
        <div class="fw-draw" hidden>
          <div><b>9:00 AM</b> Wolves vs. Hawks</div>
          <div><b>9:20 AM</b> Storm vs. Rebels</div>
        </div>
      </div>
      <button type="button" class="fw-try" data-draw>Build first round ${welcomeIcon('arrow')}</button>
    </div>`;
  }

  function welcomeScore() {
    return `<div class="fw-panel" data-example="live" hidden>
      <div class="fw-caption">${welcomeIcon('live')} Pit monitor <span>Demo</span></div>
      <div class="fw-board" aria-live="polite">
        <div>Wolves<strong>2</strong></div><div><span data-phase>Game clock</span><b data-clock aria-live="off">04:32</b></div><div>Hawks<strong>2</strong></div>
      </div>
      <div class="fw-controls">
        <button type="button" data-score="0" aria-label="Give Wolves a point">+1 Wolves</button>
        <button type="button" data-again aria-label="Reset sample match">${welcomeIcon('reset')}</button>
        <button type="button" data-score="1" aria-label="Give Hawks a point">+1 Hawks</button>
      </div>
      <p class="fw-hint" data-status>Give a team a point to start the break.</p>
    </div>`;
  }

  export function fieldWelcomeView() {
    return `<div class="fm-welcome" data-topic="play">
      <div class="fw-art" aria-hidden="true">
        <div class="fw-scene"><div class="fw-sign">
          <svg viewBox="0 0 160 38" fill="currentColor"><path d="m4 33 41-23 10 6L82 0l27 18 10-5 36 20-37-13-12 5-24-14-14 10 14-4 17 12-27-6-36 12 15-13-7-5Z"/></svg>
          <strong>PINE RIDGE</strong><small>Paintball</small>
        </div></div>
      </div>
      <div class="fw-intro" aria-live="polite">${welcomeTopics.map(([key,,title,highlight,description],i)=>
        `<div data-copy="${key}"${i?' hidden':''}><h1>${title} <em>${highlight}</em></h1><p>${description}</p></div>`).join('')}</div>
      <div class="fw-preview">
        <div class="fw-tabs" role="group" aria-label="Try a Field Manager example">
          ${welcomeTopics.map(([key,label],i)=>`<button type="button" data-topic-key="${key}" aria-pressed="${i===0}">${welcomeIcon(key)}${label}</button>`).join('')}
        </div>
        ${welcomePoll()}${welcomeDraw()}${welcomeScore()}
      </div>
      <div class="fw-next">
        <div class="fw-roles" role="group" aria-label="Choose your Field Manager workspace">
          <button type="button" data-action="select-start-role" data-start-role="field">Run my field ${welcomeIcon('arrow')}</button>
          <button type="button" data-action="select-start-role" data-start-role="league">Run my league ${welcomeIcon('arrow')}</button>
        </div>
        <a href="https://www.pbnetwork.tv/game-time/app/controller">Scrimmages, challenges &amp; practice in Game Time ${welcomeIcon('external')}</a>
      </div>
    </div>`;
  }

  export function bindFieldWelcome(root) {
    if (!root) return;
    const get = selector => root.querySelector(selector);
    const each = (selector, fn) => root.querySelectorAll(selector).forEach(fn);
    let deadline = 0, timer;
    function vote(choice = -1) {
      const total = choice < 0 ? 24 : 25;
      each('[data-vote]', (button,i) => {
        const selected = i === choice;
        const count = (i ? 8 : 16) + Number(selected);
        button.setAttribute('aria-pressed',String(selected));
        button.style.setProperty('--share',count / total * 100 + '%');
        button.querySelector('b').textContent = count + ' votes';
      });
      get('[data-tally]').textContent = choice < 0 ? '24 votes · Tap a day to try it' : '25 votes · Tap your pick to undo';
    }
    function tick() {
      if (!root.isConnected) return;
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      get('[data-clock]').textContent = left === 60 ? '01:00' : '00:' + String(left).padStart(2,'0');
      if (left) timer = setTimeout(tick, 250);
      else resetScore();
    }
    function resetScore() {
      clearTimeout(timer);
      deadline = 0;
      each('[data-score]', button => { button.disabled = false; });
      each('.fw-board strong', score => { score.textContent = '2'; });
      get('[data-clock]').textContent = '04:32';
      get('[data-phase]').textContent = 'Game clock';
      get('[data-status]').textContent = 'Give a team a point to start the break.';
    }
    vote();
    root.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button || button.disabled) return;
      const data = button.dataset;
      if (data.topicKey) {
        if (root.dataset.topic === data.topicKey) return;
        root.dataset.topic = data.topicKey;
        each('[data-topic-key]', tab => tab.setAttribute('aria-pressed', String(tab === button)));
        each('[data-example],[data-copy]', el => { el.hidden = (el.dataset.example || el.dataset.copy) !== data.topicKey; });
        resetScore();
      } else if (data.vote !== undefined) {
        vote(button.getAttribute('aria-pressed') === 'true' ? -1 : Number(data.vote));
      } else if (data.draw !== undefined) {
        const showDraw = get('.fw-draw').hidden;
        get('.fw-draw').hidden = !showDraw;
        get('.fw-teams').hidden = showDraw;
        button.innerHTML = showDraw ? 'View registered teams' : 'Build first round ' + welcomeIcon('arrow');
      } else if (data.score !== undefined && !deadline) {
        root.querySelectorAll('.fw-board strong')[Number(data.score)].textContent = '3';
        get('[data-phase]').textContent = 'Break clock';
        get('[data-status]').textContent = 'Score updated · Reset to try again.';
        each('[data-score]', control => { control.disabled = true; });
        get('[data-again]').focus({preventScroll:true});
        deadline = Date.now() + 60000;
        tick();
      } else if (data.again !== undefined) resetScore();
    });
  }

