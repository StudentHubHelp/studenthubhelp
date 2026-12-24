(function () {
  'use strict';

  function isEnabledValue(value) {
    return ['true', '1', 'on', 'yes'].includes(
      String(value == null ? 'false' : value).trim().toLowerCase()
    );
  }

  async function readAvailability(db) {
    if (!db || typeof db.from !== 'function') return false;

    try {
      const { data, error } = await db
        .from('booking_availability')
        .select('booking_enabled')
        .maybeSingle();

      if (error) throw error;
      return isEnabledValue(data && data.booking_enabled);
    } catch (error) {
      console.warn('Booking availability could not be verified; booking stays disabled.', error);
      return false;
    }
  }

  async function refresh(db, options) {
    const config = options || {};
    const enabled = await readAvailability(db);
    const buttonIds = Array.isArray(config.buttonIds)
      ? config.buttonIds
      : [config.buttonId || 'bookBtn'];

    buttonIds.forEach(function (id) {
      const button = id ? document.getElementById(id) : null;
      if (button) button.hidden = !enabled;
    });

    const notice = document.getElementById(config.noticeId || 'bookingPausedNotice');
    if (notice) notice.hidden = enabled;

    if (config.noteSelector) {
      document.querySelectorAll(config.noteSelector).forEach(function (note) {
        note.hidden = !enabled;
      });
    }

    const modal = document.getElementById(config.modalId || 'bookingModal');
    if (
      !enabled &&
      modal &&
      modal.classList.contains('show') &&
      typeof config.closeModal === 'function'
    ) {
      config.closeModal();
    }

    return enabled;
  }

  window.SHBookingControl = {
    isEnabledValue: isEnabledValue,
    readAvailability: readAvailability,
    refresh: refresh
  };
})();
