// Version notes for the BAM ADMIN TOOL. Newest first.
// To release a new version: add a new entry at the TOP of this list. The version number and date
// shown in the app come from the first entry. Version scheme: +0.1 for small changes, +1.0 for big ones.
export const VERSION_NOTES = [
  {
    version: "5.1.0",
    date: "19 Dec 2026",
    title: "Administrator access, invitations, tidier screens",
    changes: [
      "New Administrator access level. Only administrators see the Activity Log and the new Users page. The Activity Log is also locked in the database.",
      "Invitation only: administrators invite new users by email from the Users page. The Sign Up tab is gone. Forgot password still works.",
      "Notification bell for administrators: added, edited or deleted locations and packages, refunds, voided sales, archived or restored players, and new invitations.",
      "Daily Sales: new Enrollment option next to Merchandise, a modern date picker, and a player picker you can search by typing.",
      "Match Days now also has the searchable player picker and the new date picker.",
      "Parents: each parent is marked Mother, Father, Guardian or Other. Phone is required, email is optional. Click a parent to see their children and birth dates.",
      "Players: the parent column is removed. Click a player to see the parent or guardian and phone number. A player can have a second parent or guardian.",
      "Inventory: Add stock and Remove stock are now icons with hover labels. Adding stock shows a reminder to use Orders for items that came from the printer. New subtitle.",
      "Tighter Inventory, Merchandise and low stock rows with aligned columns, and smaller fonts in the attendance day view. Arca and the other location counts now line up.",
      "Dashboard: Add player button removed, more room on the right of the weekly attendance total. The space at the top of every page is now the same.",
    ],
  },
  {
    version: "5.0.0",
    date: "18 Dec 2026",
    title: "Orders, printer tracking, issues, returns and refunds",
    changes: [
      "Inventory now has four tabs: Stock, Orders, Outlook and Issues.",
      "Orders: record each supplier order with its tracking number. Receive deliveries in parts, and record damaged or missing items.",
      "Printer: send what has arrived to the printer, then count items back when they return, even when orders are mixed. Good items go to On hand automatically with a stock history entry. Misprints are put on hold.",
      "Issues: one list of everything to report to the supplier or printer, and every item on hold, with Mark as reported and Resolve.",
      "Outlook: see On hand, Waiting, At printer, On order and On hold per size, and set a Critical level. The Dashboard low stock card now uses your critical levels.",
      "Daily Sales: new Return button for customer returns, with cash refund or replacement.",
      "Players: new Refund a package button in the package history. Refunds are taken off Revenue on the day they are saved.",
      "Revenue (Enrollment tab) shows refunds as negative lines and subtracts them from the totals.",
      "Activity Log records all orders, printer trips, issues, returns and refunds.",
      "Includes the 4.7.1 fix for the Enrollment tab. Needs migration_supply_chain.sql to be run once in Supabase.",
    ],
  },
  {
    version: "4.7.1",
    date: "17 Dec 2026",
    title: "Enrollment tab fix",
    changes: [
      "Fixed the Enrollment tab (revenue list) staying on Loading since 4.6.0. It now shows transactions again.",
    ],
  },
  {
    version: "4.7.0",
    date: "16 Dec 2026",
    title: "Choose the order of merchandise items",
    changes: [
      "Merchandise: each item heading has up and down arrows to set the order of your items (for example Jersey Red, Jersey Blue, Shorts, Jackets, Socks, Bags). The order is used in Merchandise, Inventory and the Daily Sales dropdown.",
      "Merchandise: new Rename button on each item heading. It renames every size of the item at once. Past sales keep the name they were sold under.",
      "New items are added at the end of the list. Move them up with the arrows.",
    ],
  },
  {
    version: "4.6.0",
    date: "16 Dec 2026",
    title: "Archive players and neater item picker",
    changes: [
      "Players: the Delete button is now Archive. An archived player is hidden from every list (players, attendance, sales, match days, dashboard counts) but all of their history is kept. Nothing is lost.",
      "Players: new Archived tab shows who was archived, when and by whom, with a Restore button to bring a player back.",
      "Archived players still show by name in past sales, payments, attendance exports and the Activity Log.",
      "Dashboard attendance: the day headings now show the date on top and the day name below, for example Dec 14 over Mon.",
      "Daily Sales and camp kits: the item dropdown now lists each item once. Click an item to open its sizes, which are always in order and written as Kids XS, Kids S, Kids M, Kids L, Kids XL, Adult S, Adult M, Adult L, Adult XL. Stock and price are lined up, and sizes with no stock are greyed out.",
      "Sizes are shown this way everywhere in the app (Merchandise, Inventory, Dashboard low stock, Activity Log, exports). Socks and one size items stay as they are.",
    ],
  },
  {
    version: "4.5.1",
    date: "16 Dec 2026",
    title: "Neater item dropdowns",
    changes: [
      "Daily Sales and Enrollment (camp kits): the item dropdowns now show each item as a heading with its sizes underneath, always in order: XS Kids, S Kids, M Kids, L Kids, XL Kids, then S Adult, M Adult, L Adult, XL Adult (socks: S, M, L, XL).",
      "Stock and price are lined up in columns so the list is easy to scan. Items that are out of stock are greyed out and marked.",
      "Size ordering also copes with sizes typed in a different way, such as Kids S or numbers like 8 and 10.",
    ],
  },
  {
    version: "4.5.0",
    date: "15 Dec 2026",
    title: "Activity Log",
    changes: [
      "New Activity Log tab in the left menu: a record of every add, edit and delete, showing who did it, when, and what changed. Entries cannot be changed or removed by anyone.",
      "Filter by dates, user, type (sales, enrollments and package payments, match day payments, attendance, stock, players and parents, setup) and action (Added, Edited, Deleted). Search the results and export them as a spreadsheet.",
      "Voided sales and match day payments, deleted players, and edits to details such as phone numbers or prices now show up in the log.",
      "Existing enrollments, payments, sales, stock changes, players and parents were copied into the log with their original dates.",
      "Includes the 4.4.1 fix below.",
    ],
  },
  {
    version: "4.4.1",
    date: "15 Dec 2026",
    title: "Attendance column fix",
    changes: [
      "Marking attendance: on a small window, the colored background behind the Arca sessions no longer shows through the player name area when you scroll sideways.",
    ],
  },
  {
    version: "4.4.0",
    date: "8 Dec 2026",
    title: "Easier daily attendance and week view",
    changes: [
      "Marking attendance: the attendance summary now sits on top of each location's column. Locations with 2 or more sessions show 1st session, 2nd session and Total above their columns.",
      "Marking attendance: the player name stays in place when you scroll sideways. Only the nickname, birthday and attendance columns move.",
      "Marking attendance: the light colored box behind 1st session and 2nd session is now a neat rounded rectangle, including at the top.",
      "Dashboard attendance: titled Attendance (current week), with arrows to look at previous or later weeks. Days show as Mon - Dec 7, Tue - Dec 8, and so on.",
      "Attendance calendar: weeks now start on Monday, and Saturday and Sunday have a slightly darker background so weekends stand out.",
      "Version notes: removed the extra lines at the top and bottom of the window.",
    ],
  },
  {
    version: "4.3.1",
    date: "8 Dec 2026",
    title: "Easier to read attendance",
    changes: [
      "Dashboard weekly attendance: each location is one line with its total, like Ateneo. A location with 2 or more sessions shows a breakdown (1st session, 2nd session) right under its total.",
      "Attendance calendar: each day now shows one small box per location, with the total and the session breakdown inside it.",
      "Marking attendance: when a location has 2 or more sessions, its 1st session and 2nd session columns sit on one light colored background so they are easy to see as a pair.",
      "Version notes: click the version number at the bottom of the left menu to see what changed in each version.",
    ],
  },
  {
    version: "4.3.0",
    date: "8 Dec 2026",
    title: "Two sessions in one day, recent transactions",
    changes: [
      "Locations can have more than one session per day (set Sessions per day when editing a location). Arca can now have a 1st session and a 2nd session.",
      "Marking attendance shows a button for each session. A player who attends both sessions uses 1 credit for the day, and the 2nd session shows that it shares the day's credit.",
      "The day view shows each location's 1st session, 2nd session and Total at the top. Two locations on the same day each get their own box.",
      "Dashboard: removed the Revenue today and Revenue this month boxes.",
      "Dashboard: new Recent transactions box with the latest sales, latest enrollments and latest payments received.",
      "Existing attendance counts as the 1st session. Needs the migration_two_sessions.sql file in Supabase.",
    ],
  },
  {
    version: "4.2.2",
    date: "7 Dec 2026",
    title: "XS Kids size",
    changes: [
      "XS Kids is back as the first size, ahead of S Kids. New products created with the standard apparel sizes include it.",
    ],
  },
  {
    version: "4.2.1",
    date: "7 Dec 2026",
    title: "Size order",
    changes: [
      "Merchandise, Inventory and Daily Sales now list sizes in a fixed order: Kids sizes first (S, M, L, XL), then Adult sizes (S, M, L, XL). Socks go S, M, L, XL.",
    ],
  },
  {
    version: "4.2.0",
    date: "7 Dec 2026",
    title: "Forgot password",
    changes: [
      "New Forgot password? link on the sign in screen. Enter your email to get a reset link, then choose a new password.",
      "New Change password option at the bottom of the left menu for people who are already signed in.",
      "If a reset link has expired, the sign in screen says so and asks you to request a new one.",
      "Needs the Site URL and Redirect URL set in Supabase under Authentication, URL Configuration.",
    ],
  },
  {
    version: "4.1.0",
    date: "7 Dec 2026",
    title: "Merchandise photos, discounts, week view",
    changes: [
      "Merchandise photos: add one photo per item. It shows in Merchandise, beside the sizes in Inventory, and when picking an item in Daily Sales. Needs the migration_merch_photos.sql file in Supabase.",
      "Discounts can be entered as a peso amount or a percentage, in Enrollment, Extend expiry, Match days and Daily Sales. The app records the peso amount.",
      "Hover labels (Edit, Delete, Enroll and others) now appear on all icon buttons, including in Players and Parents.",
      "Removed dashes from the wording across the app.",
      "Dashboard attendance now shows the current week, Monday to Sunday.",
    ],
  },
  {
    version: "4.0.0",
    date: "7 Dec 2026",
    title: "New look and Extend Expiry",
    changes: [
      "Redesign with the Barça Academy logo, FC Barcelona fonts and the club blue and red, with a dark menu that can collapse to icons.",
      "New Dashboard: active players, players enrolled by package type, packages to follow up, weekly attendance per location, payments due soon, low stock and a legend.",
      "Extend Expiry for Performance, Flexible and Unlimited packages, with free sessions, notes, optional payment and credit for past attendance.",
      "Help / Manual tab with the user manual, a glossary and a keyword index. Needs the migration_expiry_extensions.sql file in Supabase.",
      "Fixed dates being a day off before 8am Manila time.",
    ],
  },
];
