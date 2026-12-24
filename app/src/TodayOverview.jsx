import './css/lazy.css';
import DayGlance from './DayGlance.jsx';
import TodayView from '../../src/views/TodayView.jsx';

/**
 * Overview subview of the start page. Loaded on demand so the heavier day
 * agenda, weekly helpers and closure card do not block the first visit.
 */
export default function TodayOverview({ glanceProps, viewProps }) {
  return (
    <>
      <DayGlance {...glanceProps} />
      <TodayView {...viewProps} />
    </>
  );
}
