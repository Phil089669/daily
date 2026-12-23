/** Calm permission texts for browser notifications, shared by request and toggle. */
export function notificationNote(permission, context = 'request') {
  if (context === 'off') {
    return 'Browser-Benachrichtigungen sind ausgeschaltet. Hinweise erscheinen weiterhin innerhalb von Dayclear.';
  }
  if (context === 'toggle') {
    if (permission === 'granted') {
      return 'Browser-Benachrichtigungen sind an. Dayclear meldet sich ruhig am Blockende und bei fälligen Aufgaben.';
    }
    if (permission === 'denied') {
      return 'Benachrichtigungen sind für diese Seite im Browser blockiert. Du kannst das in den Browser-Einstellungen ändern; innerhalb von Dayclear erscheinen Erinnerungen weiterhin.';
    }
    if (permission === 'unsupported') {
      return 'Dieser Browser unterstützt keine System-Benachrichtigungen. Hinweise erscheinen weiterhin innerhalb von Dayclear.';
    }
    return '';
  }
  if (permission === 'granted') {
    return 'Benachrichtigungen sind erlaubt. Dayclear meldet sich jetzt ruhig am Blockende und bei fälligen Aufgaben – solange die App geöffnet oder im Hintergrund offen ist.';
  }
  if (permission === 'denied') {
    return 'Benachrichtigungen wurden nicht erlaubt. Du kannst das in den Browser-Einstellungen für diese Seite ändern; innerhalb von Dayclear erscheinen Erinnerungen weiterhin.';
  }
  if (permission === 'unsupported') {
    return 'Dieser Browser unterstützt keine System-Benachrichtigungen. Erinnerungen und Blockende erscheinen weiterhin innerhalb von Dayclear.';
  }
  return '';
}
