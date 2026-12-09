# Phase R8 Report: Calendar (`feat/mobile-parity`)

## Scope Implemented
- **`client/src/components/calendar/CalendarDayDetailContent.jsx`**:
  - Extracted shared Day Detail sections into a single reusable component consumed by both the desktop right sidebar (`hidden lg:block` `calendar-day-drawer`) and the mobile Day Detail `BottomSheet` (`calendar-day-sheet`).
  - Replaced `truncate` on scheduled event titles and book titles with `break-words` so important titles wrap cleanly instead of clipping on narrow phones.
  - Raised action controls inside the Daily Spending row (`Hide badges` / `Treasury`) to `44px` minimum touch height.
- **`client/src/pages/CalendarPage.jsx`**:
  - Connected `useHomeLocation()` so `liveTodayKey` and the Calendar timezone label default to the unified Home Location timezone (`homeLocation?.timezone || DEFAULT_TIMEZONE`).
  - Compacted the 2x2 KPI stat strip (`p-3 sm:p-5`, `text-xl sm:text-3xl`) and converted `calendar-filter-strip` into a single horizontally scrollable row on phones (`flex-nowrap overflow-x-auto no-scrollbar md:flex-wrap`, `shrink-0 whitespace-nowrap`) while keeping desktop wrapping untouched.
  - Added horizontal touch swipe support (`onTouchStart` / `onTouchEnd`, threshold `>= 56px`) on `calendar-canvas` to step Month/Week pages.
  - Added mobile Day Detail `<BottomSheet open={mobileDaySheetOpen} testId="calendar-day-sheet">` triggered when tapping any calendar day cell on `<1024px`.
  - Added delete confirmation `<BottomSheet open={Boolean(pendingDeleteEvent)} testId="calendar-delete-confirm-sheet">` so deleting a scheduled event from Day Detail or the Reminders panel always asks for explicit confirmation (`Keep Event` / `Remove Event`).
- **`client/src/components/calendar/CalendarRemindersPanel.jsx`**:
  - Restyled `CalendarEventModal` and `CalendarObservancesModal` as bottom-sheet-aligned modals on phones (`items-end md:items-center`, `rounded-t-2xl md:rounded-2xl`, drag handle pill `md:hidden`, safe-area bottom inset) while preserving centered modal presentation on tablet/desktop.
  - Routed Delete button clicks to pass the full event context (`onDeleteEvent(ev)`) to the confirmation sheet.
- **`client/src/components/ui/index.jsx`**:
  - Added `testId` prop forwarding (`data-testid={testId}`) on `BottomSheet`.

## Verification Evidence
1. **Production Build (`npm run build:client`)**: Passed (`2308` modules transformed, zero errors).
2. **Playwright E2E (`node scripts/verify-r8-calendar.mjs`, API `:5064`, Vite `:5184`)**:
   - `Phase R8 Calendar verification PASSED.`
   - Verified `calendar-filter-strip` renders as a single `nowrap` horizontal row at `360x800` and wraps normally (`wrap`) at `1280x800`.
   - Verified desktop `calendar-day-drawer` is hidden at `360x800` and visible side-by-side at `1280x800`.
   - Verified Month day cells meet `>= 44px` height, tapping a cell opens `calendar-day-sheet` (`BottomSheet`), creating an event and clicking Delete opens `calendar-delete-confirm-sheet` before deleting, Observances modal opens cleanly, and Week + Year (52w) views render cleanly.
   - Visually inspected `reports/mobile/r8_calendar/r8_calendar_month_360.png`, `r8_calendar_day_sheet_360.png`, and `r8_calendar_desktop_1280.png`.
   - Cleaned up temporary E2E user and Atlas records on exit.
3. **Security Scan (`npm run security:scan`)**: Passed (`1332 tracked files checked, 0 secrets found`).
