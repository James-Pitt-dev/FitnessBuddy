(() => {
  const byId = id => document.getElementById(id);
  const form = byId('workout');
  const cards = byId('exercises-container');
  const picker = byId('exerciseModal');
  const review = byId('review');
  const search = byId('exercise-search');
  const choices = [...picker.querySelectorAll('input[type=checkbox]')];
  const selected = new Set();
  let dirty = false;
  let saving = false;
  let resumeTimer = false;

  function notice(message) {
    byId('notice').textContent = message;
    byId('notice').hidden = !message;
  }

  function totals() {
    const sets = cards.querySelectorAll('.set');
    let volume = 0;
    for (const row of sets) {
      volume += Number(row.querySelector('.reps').value) * Number(row.querySelector('.weight').value);
    }
    const count = cards.querySelectorAll('.lift').length;
    byId('exerciseCount').textContent = count;
    byId('setCount').textContent = sets.length;
    byId('volume').textContent = volume.toLocaleString() + ' lb';
    byId('empty').hidden = !!count;
  }

  // Derive field names from the current order after every structural change.
  function sync() {
    cards.querySelectorAll('.lift').forEach((card, i) => {
      const prefix = 'workout[exercises][' + i + ']';
      const title = card.querySelector('h3').textContent;
      card.querySelector('.lift-id').name = prefix + '[exercise]';
      card.querySelector('.last-set').name = prefix + '[sets][0][previousWeight]';
      card.querySelector('.remove-lift').ariaLabel = 'Remove ' + title;
      const rows = card.querySelectorAll('.set');
      rows.forEach((row, j) => {
        row.querySelector('span').textContent = j + 1;
        const label = title + ', set ' + (j + 1);
        for (const field of ['reps', 'weight']) {
          const input = row.querySelector('.' + field);
          input.name = prefix + '[sets][' + j + '][' + field + ']';
          input.ariaLabel = label + (field === 'weight' ? ', weight in pounds' : ', reps');
        }
        row.querySelector('button').ariaLabel = 'Remove ' + label;
        row.querySelector('button').disabled = rows.length === 1;
      });
    });
    totals();
    dirty = true;
  }

  function appendSet(card, values = {}) {
    const row = byId('setRow').content.firstElementChild.cloneNode(true);
    row.querySelector('.reps').value = values.reps ?? '';
    row.querySelector('.weight').value = values.weight ?? '';
    card.querySelector('.sets').append(row);
    return row;
  }

  async function historyFor(card, id) {
    const label = card.querySelector('.previous');
    try {
      const response = await fetch('/workouts/previousWeight/' + encodeURIComponent(id));
      if (!response.ok) throw new Error();
      const { previousReps, previousWeight } = await response.json();
      if (!previousReps) return;
      const result = previousReps + ' reps × ' + previousWeight + ' lb';
      label.textContent = 'Last set · ' + result;
      card.querySelector('.last-set').value = result;
    } catch {
      label.textContent = 'Previous set unavailable';
    }
  }

  function appendExercise(id, name, sets = []) {
    const card = byId('exerciseCard').content.firstElementChild.cloneNode(true);
    card.querySelector('h3').textContent = name;
    card.querySelector('.lift-id').value = id;
    if (sets.length) sets.forEach(set => appendSet(card, set));
    else appendSet(card);
    cards.append(card);
    historyFor(card, id);
    return card;
  }

  function remove(item) {
    const undo = byId('undoBar');
    cards.before(undo);
    const parent = item.parentElement;
    const next = item.nextElementSibling;
    const isSet = item.classList.contains('set');
    undo.querySelector('span').textContent = isSet ? 'Set removed' : 'Exercise removed';
    item.remove();
    undo.hidden = false;
    parent.insertBefore(undo, next);
    undo.querySelector('button').onclick = () => {
      undo.replaceWith(item);
      cards.before(undo);
      undo.hidden = true;
      sync();
      item.querySelector('.reps').focus();
    };
    sync();
    undo.querySelector('button').focus({ preventScroll: true });
  }

  cards.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const card = button.closest('.lift');
    if (button.matches('.remove-lift')) remove(card);
    if (button.matches('.remove-set')) remove(button.closest('.set'));
    if (button.matches('.add-set')) {
      const last = [...card.querySelectorAll('.set')].at(-1);
      const row = appendSet(card, {
        reps: last.querySelector('.reps').value,
        weight: last.querySelector('.weight').value
      });
      sync();
      row.querySelector('.reps').focus();
      row.querySelector('.reps').select();
    }
  });

  function filter() {
    const terms = search.value.toLowerCase().trim().split(/\s+/);
    let matches = 0;
    for (const input of choices) {
      const label = input.closest('label');
      const text = (label.textContent + ' ' + input.dataset.target).toLowerCase();
      label.hidden = !terms.every(term => text.includes(term));
      if (!label.hidden) matches++;
    }
    byId('noMatches').hidden = matches > 0;
    byId('exercise-list').scrollTop = 0;
  }

  function selectionStatus() {
    byId('addSelected').disabled = !selected.size;
    byId('addSelected').textContent = selected.size ? 'Add selected (' + selected.size + ')' : 'Add selected';
  }

  byId('add-exercise').onclick = () => {
    selected.clear();
    choices.forEach(input => input.checked = false);
    search.value = '';
    filter();
    selectionStatus();
    picker.showModal();
  };
  picker.onchange = ({ target }) => {
    if (target.type !== 'checkbox') return;
    if (target.checked) selected.add(target);
    else selected.delete(target);
    selectionStatus();
  };
  search.oninput = filter;
  byId('addSelected').onclick = () => {
    const added = [...selected].map(input => appendExercise(input.value, input.dataset.name));
    sync();
    notice('');
    picker.close();
    added[0].querySelector('.reps').focus();
  };
  document.querySelectorAll('[data-close]').forEach(button => {
    button.onclick = () => button.closest('dialog').close();
  });

  form.oninput = () => {
    dirty = true;
    totals();
  };
  window.addEventListener('beforeunload', event => {
    if (dirty && !saving) {
      event.preventDefault();
      event.returnValue = true;
    }
  });

  function line(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    byId('workoutDetails').append(node);
  }

  form.onsubmit = event => {
    if (saving) return;
    event.preventDefault();
    if (!cards.querySelector('.lift')) {
      notice('Add an exercise before reviewing your workout.');
      byId('add-exercise').focus();
      return;
    }
    resumeTimer = sessionClock.running();
    const duration = sessionClock.pause();
    byId('workoutDetails').replaceChildren();
    line('h3', byId('title').value);
    line('p', duration + ' · ' + byId('setCount').textContent + ' sets · ' + byId('volume').textContent);
    if (byId('notes').value) line('p', byId('notes').value);
    for (const card of cards.querySelectorAll('.lift')) {
      line('h4', card.querySelector('h3').textContent);
      for (const row of card.querySelectorAll('.set')) {
        line('div', 'Set ' + row.querySelector('span').textContent + ' · ' +
          row.querySelector('.reps').value + ' reps × ' + (row.querySelector('.weight').value || 0) + ' lb');
      }
    }
    review.showModal();
  };
  review.onclose = () => {
    if (resumeTimer && !saving) sessionClock.start();
  };
  byId('confirmButton').onclick = () => {
    if (saving) return;
    for (const input of cards.querySelectorAll('.weight')) {
      if (!input.value) input.value = '0';
    }
    saving = true;
    byId('confirmButton').disabled = true;
    byId('confirmButton').textContent = 'Saving…';
    form.requestSubmit();
  };
  window.addEventListener('pageshow', event => {
    if (event.persisted && saving) {
      saving = false;
      resumeTimer = false;
      review.close();
      byId('confirmButton').disabled = false;
      byId('confirmButton').textContent = 'Save workout';
    }
  });

  async function loadTemplate(id) {
    notice('Loading workout…');
    form.querySelector('.builder').inert = true;
    try {
      const response = await fetch('/workouts/template/' + encodeURIComponent(id));
      if (!response.ok) throw new Error();
      const data = await response.json();
      byId('title').value = data.title || '';
      byId('notes').value = data.notes || '';
      byId('notesPanel').open = !!data.notes;
      for (const {exercise, sets} of data.exercises) {
        if (exercise) appendExercise(exercise._id, exercise.name, sets);
      }
      sync();
      dirty = false;
      notice(cards.childElementCount === data.exercises.length ? '' : 'Some template exercises are no longer available.');
    } catch {
      notice('Unable to load the template. You can still create a new workout.');
    } finally {
      form.querySelector('.builder').inert = false;
    }
  }
  const template = new URLSearchParams(location.search).get('template');
  if (template) loadTemplate(template);
})();
