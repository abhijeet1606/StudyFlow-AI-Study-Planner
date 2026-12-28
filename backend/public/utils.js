// Get date string YYYY-MM-DD from a Date object,
// using local timezone (fixes UTC shift bug)
function getLocalDateString(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');

  return `${y}-${m}-${d}`;
}


// Count distinct consecutive study dates up to today
async function computeStreak() {
  try {
    const response = await window.fetch('/api/schedule', {
      headers: {
        'Authorization': 'Bearer ' + localStorage.getItem('token')
      }
    });

    if (!response.ok) {
      throw new Error('Failed to fetch schedule');
    }

    const slots = await response.json();

    if (!Array.isArray(slots) || slots.length === 0) {
      return {
        count: 0,
        dates: []
      };
    }

    // A streak is based ONLY on completed study sessions.
    const completedDates = new Set(
      slots
        .filter(slot => slot.completed)
        .map(slot => String(slot.date).slice(0, 10))
    );

    if (completedDates.size === 0) {
      return {
        count: 0,
        dates: []
      };
    }

    const sortedDates = [...completedDates].sort();

    const today = new Date();

    const todayString = getLocalDateString(today);

    // If the user has not studied today yet,
    // allow the streak to continue from yesterday.
    let startDate = new Date(today);

    if (!completedDates.has(todayString)) {
      startDate.setDate(startDate.getDate() - 1);
    }

    let streak = 0;
    const streakDates = [];

    // Count consecutive completed days.
    for (let i = 0; i < 365; i++) {
      const dateString = getLocalDateString(startDate);

      if (!completedDates.has(dateString)) {
        break;
      }

      streak++;
      streakDates.push(dateString);

      startDate.setDate(startDate.getDate() - 1);
    }

    return {
      count: streak,
      dates: sortedDates
    };

  } catch (err) {
    console.error('Error calculating streak:', err);

    return {
      count: 0,
      dates: []
    };
  }
}


// Export functions so dashboard.js can import them
export {
  getLocalDateString,
  computeStreak
};