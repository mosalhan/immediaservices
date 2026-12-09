/*
 * Plays the drill on the landing page. The positions come from drill-data.js, which the
 * build makes from a real drill using the app's own animation engine.
 */
(function () {
  'use strict';

  var data = window.PITCHSIDE_DRILL;
  var pitch = document.getElementById('pitch');
  if (!data || !pitch) return;

  var NS = 'http://www.w3.org/2000/svg';
  var HOLD_MS = 1400;
  var make = function (name, attributes) {
    var node = document.createElementNS(NS, name);
    Object.keys(attributes || {}).forEach(function (key) {
      node.setAttribute(key, attributes[key]);
    });
    return node;
  };

  var svg = make('svg', { viewBox: '0 0 ' + data.width + ' ' + data.height, 'aria-hidden': 'true' });
  svg.innerHTML = data.surface;
  var colours = data.colours;

  var arrowLayer = make('g', { transform: 'translate(' + data.margin + ' ' + data.margin + ')' });
  var strokeWidth = Math.max(1.5, data.unit * 0.17);
  var arrows = data.arrows.map(function (arrow) {
    var colour = arrow.style === 'shot' ? colours.shot : colours.arrow;
    var group = make('g', { opacity: '0' });
    var shaft = make('path', {
      d: arrow.d,
      fill: 'none',
      stroke: colour,
      'stroke-width': strokeWidth,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    });
    if (arrow.style === 'run') shaft.setAttribute('stroke-dasharray', strokeWidth * 3 + ' ' + strokeWidth * 2.5);
    group.appendChild(shaft);
    group.appendChild(make('polygon', { points: arrow.head, fill: colour }));
    arrowLayer.appendChild(group);
    return { node: group, opacity: arrow.opacity };
  });
  svg.appendChild(arrowLayer);

  // Players first, the ball last, so the ball is never hidden under a marker.
  var ordered = data.entities.slice().sort(function (a, b) {
    return (a.kind === 'ball' ? 1 : 0) - (b.kind === 'ball' ? 1 : 0);
  });
  var entities = ordered.map(function (entity) {
    var group = make('g');
    var half = entity.size / 2;
    if (entity.kind === 'ball') {
      group.appendChild(
        make('circle', {
          r: half,
          fill: colours.ball,
          stroke: colours.ballOutline,
          'stroke-width': Math.max(1, data.unit * 0.14),
        }),
      );
    } else {
      var away = entity.team === 'away';
      var ring = Math.max(1, data.unit * (away ? 0.3 : 0.12));
      // Teams differ by more than colour: away markers are hollow with a heavy ring,
      // and goalkeepers are squares.
      group.appendChild(
        make('rect', {
          x: -half + ring / 2,
          y: -half + ring / 2,
          width: entity.size - ring,
          height: entity.size - ring,
          rx: entity.kind === 'goalkeeper' ? data.unit * 0.45 : half,
          fill: away ? colours.away : colours.home,
          stroke: away ? colours.awayBorder : '#FFFFFF',
          'stroke-width': ring,
        }),
      );
      if (entity.label) {
        var label = make('text', {
          'text-anchor': 'middle',
          'dominant-baseline': 'central',
          'font-size': data.unit * (entity.label.length > 1 ? 0.78 : 1),
          fill: away ? colours.awayText : colours.homeText,
        });
        label.textContent = entity.label;
        group.appendChild(label);
      }
    }
    svg.appendChild(group);
    return { node: group, path: entity.path };
  });
  pitch.appendChild(svg);

  var timeline = document.getElementById('timeline');
  var bars = data.phases.map(function (phase, index) {
    var end = index + 1 < data.phases.length ? data.phases[index + 1].startMs : data.durationMs;
    var track = document.createElement('span');
    var fill = document.createElement('i');
    track.style.flexGrow = String(end - phase.startMs);
    track.appendChild(fill);
    if (timeline) timeline.appendChild(track);
    return { fill: fill, start: phase.startMs, end: end };
  });

  var stepText = document.getElementById('drill-step');
  var titleText = document.getElementById('drill-title');
  var instructionText = document.getElementById('drill-instruction');
  var shownPhase = -1;

  var lastFrame = entities[0].path.length / 2 - 1;
  function draw(time) {
    var exact = Math.min(time / data.frameMs, lastFrame);
    var index = Math.min(Math.floor(exact), lastFrame - 1);
    var part = exact - index;
    entities.forEach(function (entity) {
      var p = entity.path;
      var x = p[index * 2] + (p[index * 2 + 2] - p[index * 2]) * part;
      var y = p[index * 2 + 1] + (p[index * 2 + 3] - p[index * 2 + 1]) * part;
      entity.node.setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ')');
    });
    arrows.forEach(function (arrow) {
      var o = arrow.opacity;
      arrow.node.setAttribute('opacity', (o[index] + (o[index + 1] - o[index]) * part).toFixed(2));
    });
    var phase = 0;
    bars.forEach(function (bar, i) {
      var share = Math.max(0, Math.min(1, (time - bar.start) / (bar.end - bar.start)));
      bar.fill.style.width = share * 100 + '%';
      if (time >= bar.start) phase = i;
    });
    if (phase !== shownPhase) {
      shownPhase = phase;
      if (stepText) stepText.textContent = 'Step ' + (phase + 1) + ' of ' + data.phases.length;
      if (titleText) titleText.textContent = data.phases[phase].title;
      if (instructionText) instructionText.textContent = data.phases[phase].instruction;
    }
  }

  var button = document.getElementById('drill-play');
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  var playing = !reduced.matches;
  var time = 0;
  var previous = null;
  var frame = 0;

  function setPlaying(next) {
    playing = next;
    previous = null;
    if (button) {
      button.textContent = playing ? 'Pause' : 'Play';
      button.setAttribute('aria-pressed', playing ? 'true' : 'false');
    }
    cancelAnimationFrame(frame);
    if (playing) frame = requestAnimationFrame(tick);
  }

  function tick(now) {
    if (previous !== null) time += Math.min(now - previous, 100);
    previous = now;
    // The last picture is held for a moment, then the drill starts again.
    if (time > data.durationMs + HOLD_MS) time = 0;
    draw(Math.min(time, data.durationMs));
    if (playing) frame = requestAnimationFrame(tick);
  }

  if (button) {
    button.addEventListener('click', function () {
      setPlaying(!playing);
    });
  }
  // Nothing moves off screen or in a hidden tab.
  if ('IntersectionObserver' in window) {
    var wanted = playing;
    new IntersectionObserver(function (entries) {
      var visible = entries[0].isIntersecting;
      if (!visible && playing) {
        wanted = true;
        setPlaying(false);
      } else if (visible && wanted && !playing) {
        setPlaying(true);
      }
    }).observe(pitch);
    if (button) {
      button.addEventListener('click', function () {
        wanted = playing;
      });
    }
  }

  draw(reduced.matches ? data.durationMs * 0.55 : 0);
  setPlaying(playing);
})();
