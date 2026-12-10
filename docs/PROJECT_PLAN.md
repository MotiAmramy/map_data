<div dir="rtl">

# תוכנית מימוש — מערכת מפה וישויות אינטראקטיבית

## 1. מטרת המוצר

מערכת לניהול ומחקר של ישויות מרחביות על מפה אינטראקטיבית, עם טבלת פרטים מתחת למפה.
יש ליצור קשר מלא בין המפה לטבלה: בחירה של ישות בטבלה תסומן ותתמרכז במפה, ובחירה במפה תציג את פרטי הישויות ותחבר לסרגל הטבלה.

## 2. דרישות MVP

### ישויות

- ישות יכולה להיות נקודה או פוליגון.
- שדות ראשוניים:
  - `name` — שם הישועת.
  - `category` — קטגוריה.
  - `status` — סטטוס.
  - `address` — כתובת.
  - `description` — תיאור.
  - `geometry` — נקודה או פוליגון בפורמט GeoJSON.
  - `createdAt` — תאריך יצירה.
  - `updatedAt` — תאריך עדכון.
- יש להזמין ישויות באמצעות API מבוסס נתונים אמיתיים.

### מפה

- מפה אינטראקטיבית מבוססת MapLibre.
- תמיכה ב־Point ו־Polygon.
- Cluster לנקודות ברמות zoom רחבות.
- בפריצה פנימה, הקלאסטר מתפרק למרקרים בודדים.
- לחיצה על ישות בודדת מציגה פרטים.
- לחיצה על Cluster מבצעת זום לאזור הקלאסטר.
- טעינת הנתונים מתבצעת לפי viewport ורמות zoom, ולא דרך הורדת כל סט הנתונים לדפדפן.
- המפה תציג מעל 100,000 ישויות ביעילות באמצעות tiles.

### טבלה

- תוצאות מפורטות של ישויות מתחת למפה.
- Pagination לצד שרת.
- חיפוש חופשי לפי שם/כתובת/תיאור.
- סינון לפי קטגוריה וסטטוס.
- Sorting לפי עמודות.
- בחירת שורה מסמנת ישות במפה.
- מצבי Loading, Empty ו־Error.

### CRUD

- יצירת ישות בעזרת טופס.
- בחירת נקודה או ציור פוליגון במפה.
- עריכת שדות ו־geometry.
- מחיקה באמצעות אישור משתמש.
- שמירת נתונים ב־PostGIS.
- הרשאות משתמשים יתווספו בשלב מאוחר ונבדלות מה־MVP.

## 3. ארכיטקטורה מוצעת

### שכבת Frontend

- Next.js באמצעות App Router.
- React ו־TypeScript.
- Server Components כברירת מחדל; Client Components רק לאינטראקטיביות (מפה, טבלה, טפסים).
- מצב הטבלה (`filters`, `search`, `page`, `pageSize`, `sort`) נשמר ב־URL (`searchParams`) — מקור האמת שהשרת קורא ממנו.
- Zustand למצב UI בלבד: `selectedEntityId`, `hoveredEntityId`, `viewport`, `tilesVersion`.
- TanStack Query לשליפת פרטי ישות בודדת מצד הלקוח בלבד (Side Panel אחרי לחיצה במפה).
- MapLibre GL JS להצגת המפה.
- טבלת `<table>` רגילה: sorting, filtering ו־pagination מתבצעים בשרת, כך שאין צורך בספריית table.
- shadcn/ui (Radix, `rtl: true`) לרכיבי UI: dialogs, selects, inputs.
- Zod לשכבת validation משותפת לשרת וללקוח.

### שכבת Backend

- Server Components קוראים ישירות ל־service layer (ללא HTTP פנימי).
- Server Actions לכל המוטציות (create/update/delete), כולל ולידציית Zod בתוך כל action.
- Route Handler יחיד לקריאה מצד הלקוח: `GET /api/entities/:id`.
- שכבת service נפרדת ללוגיקה עסקית; קבצי `src/server/*` מסומנים `server-only`.
- ORM כגון Drizzle או Prisma לשאילתות בטוחות ואינטגרציה פשוטה.
- GeoJSON קלט/פלט והמרה ל־PostGIS geometry.

### שכבת נתונים

- PostgreSQL.
- PostGIS לשמירת נקודות ופוליגונים.
- SRID `4326`/WGS84 עבור longitude ו־latitude.
- GIST spatial indexes עבור queries מרחביים.
- indexes רגילים לפי שם, קטגוריה וסטטוס.

### שכבת אריחי מפה

- Martin משמש כ־vector tile server מעל PostGIS.
- MVT/Mapbox Vector Tiles.
- MapLibre מבצע render ל־Point, Polygon ו־Clusters.
- פילטרים מוכנים לתמיכה בשכבת tiles.

## 4. זרימת בחירה וסנכרון

המצב המשותף של המסך מתחלק לשני מקומות:

**URL (`searchParams`)**: מצב שהשרת צריך כדי לשלוף נתונים:

- `search`, `category`, `status` (filters)
- `page`, `pageSize`
- `sortBy`, `sortDir`

**Zustand**: מצב UI רגעי בצד הלקוח:

- `selectedEntityId`
- `hoveredEntityId`
- `viewport`
- `tilesVersion`: מוגדל אחרי מוטציה לריענון אריחי המפה.

### שינוי filters, sort או עמוד

1. המשתמש משנה filter, מיון או עמוד.
2. ה־Client Component מעדכן את ה־URL (`router.replace` בתוך `startTransition`). שינוי filter מאפס את `page` ל־1.
3. ה־Server Component מתרנדר מחדש עם הנתונים החדשים. בינתיים `isPending` מציג מצב טעינה בלי להעלים את הטבלה.

### בחירה מטבלה

1. המשתמש בוחר שורה.
2. ה־state מעדכן את `selectedEntityId`.
3. המרקר המתאים במפה מודגש.
4. המפה מתמקדת בישות או מציגה Side Panel.

### בחירה ממפה

1. המשתמש בוחר מרקר או פוליגון.
2. ה־state מעדכן את `selectedEntityId`.
3. מופיע Side Panel עם הפרטים, שנשלפים דרך TanStack Query מ־`GET /api/entities/:id`.
4. אם הישועה נמצא בעמוד הנוכחי, שורת הטבלה מודגשת.
5. אם היא מחוץ לעמוד הנוכחי, אין forcing ל־pagination בשלב MVP.

## 5. API ראשוני

### רשימה (Server Component)

- `src/app/(dashboard)/entities/page.tsx` קורא ל־`listEntities()` ישירות מה־service.
- פרמטרים מה־URL: `page`, `pageSize`, `search`, `category`, `status`, `sortBy`, `sortDir`.
- הפרמטרים עוברים פרסור וולידציה ב־Zod (`src/lib/validation/search-params.ts`) עם ברירות מחדל.

### מוטציות (Server Actions)

קובץ: `src/app/(dashboard)/entities/actions.ts`

- `createEntity(prevState, formData) → ActionResult`
- `updateEntity(prevState, formData) → ActionResult` — ה־`id` בתוך `formData`.
- `deleteEntity(id) → ActionResult`

```ts
type ActionResult =
  | { isSuccess: true; id: string }
  | { isSuccess: false; fieldErrors?: Record<string, string[]>; message?: string };
```

- ולידציה: `entityInputSchema` (`src/lib/validation/entity-schema.ts`) רצה בכל action — כל action הוא POST endpoint ציבורי.
- שגיאות ולידציה מוחזרות כ־`ActionResult`; שגיאות לא צפויות נזרקות ונתפסות ב־`error.tsx`.
- אחרי הצלחה: `revalidatePath('/entities')` לריענון הטבלה.

### ישות יחידה (Route Handler)

- `GET /api/entities/:id` → `Entity` או `404`.
- נצרך ע"י TanStack Query ב־Side Panel. לא Server Action, כי Actions הם POST, ללא cache ורצים סדרתית.

### וקטורי מפת אריחים

- Martin מפרסם רק את המקורות שמוגדרים ב־`martin/config.yaml` (`auto_publish: false`), ו־cache האריחים כבוי.
- `/entity_points/{z}/{x}/{y}`: פונקציית PostGIS. מתחת ל־zoom 14 מחזירה clusters, ומ־14 נקודות בודדות.
- `/entity_polygons/{z}/{x}/{y}`: פונקציית PostGIS. פוליגונים מפושטים לפי zoom, מ־zoom 14 בלבד.
- פילטרים: `?category=&status=` מגיעים לפונקציה כ־`query_params`. החיפוש החופשי משפיע על הטבלה בלבד.
- ריענון אחרי מוטציה: הוספת `?v=tilesVersion` ל־tiles URL והגדלת `tilesVersion` ב־store.
- אפשרות לעטוף דרך reverse proxy בהמשך.

### מחוץ ל־MVP

- `GET /api/entities` (כולל `bbox`) יתווסף רק כשיהיה צרכן חיצוני: ייצוא CSV/GeoJSON, מצב "Table within current viewport" או אפליקציה אחרת.

## 6. מודל נתונים

מקור האמת הוא `src/server/db/schema.ts` (Drizzle). ה־SQL המלא נמצא במיגרציות שבתיקיית `drizzle/`.

- **טבלה:** `entities` עם השדות מסעיף 2. `geometry` מוגדר כ־`geometry(Geometry, 4326)`.
- **אילוצים:**
  - `entities_geometry_type_check`: רק `POINT` או `POLYGON`.
  - `entities_geometry_valid_check`: `ST_IsValid`, כדי למנוע למשל פוליגון שחותך את עצמו.
- **אינדקסים:**
  - GIST על `geometry`.
  - btree על `category`, `status`, `name` ו־`created_at`.
  - GIN עם `pg_trgm` על `name`, `address` ו־`description`, לחיפוש `ILIKE '%...%'`.
- **Trigger:** `entities_set_updated_at` מעדכן את `updated_at` בכל UPDATE.
- **ערכי `category` / `status`:** עמודות VARCHAR. הערכים המותרים מוגדרים כ־Zod enum ב־`src/lib/validation/entity-schema.ts`, כך שהוספת ערך לא דורשת מיגרציה.
- **גיאומטריה:** נכתבת כ־GeoJSON (`ST_GeomFromGeoJSON`) ונקראת תמיד דרך `ST_AsGeoJSON`.

## 7. מבנה קבצים מוצע

```
src/
├── app/
│   ├── (dashboard)/entities/
│   │   ├── page.tsx              # static shell + <Suspense> around the data (cacheComponents)
│   │   ├── error.tsx             # 'use client' — error boundary (retry)
│   │   └── actions.ts            # 'use server' — create/update/delete
│   └── api/entities/[id]/
│       └── route.ts              # GET בלבד — ל־Side Panel מהמפה
├── components/
│   ├── map/
│   │   ├── EntityMap.tsx         # 'use client' — מעטפת MapLibre
│   │   ├── EntityMapLoader.tsx   # 'use client' — dynamic(..., { ssr: false })
│   │   ├── entity-layers.ts      # layer specs: clusters, נקודות, פוליגונים, highlight
│   │   ├── GeometryEditor.tsx    # Terra Draw — ציור ועריכה של נקודה/פוליגון בתוך הדיאלוג
│   │   ├── map-config.ts         # basemap ומרכז התחלתי, משותפים לשתי המפות
│   │   └── tile-url.ts           # tile URL עם פילטרים ו־version
│   ├── table/
│   │   ├── EntitiesSection.tsx   # 'use client' — useTransition + updateQuery → URL, dialogs
│   │   ├── EntitiesTable.tsx     # 'use client' — <table> רגיל, sorting headers, בחירת שורה
│   │   ├── EntitiesToolbar.tsx   # 'use client' — search (debounce)/filters
│   │   ├── EntitiesPagination.tsx
│   │   └── EntitiesTableSkeleton.tsx
│   ├── entity/
│   │   ├── EntityForm.tsx        # 'use client' — טופס ו־geometry, useActionState
│   │   ├── EntityFormDialog.tsx  # create/edit (edit טוען דרך useEntity)
│   │   ├── CreateEntityButton.tsx
│   │   ├── EntityDetails.tsx     # Side Panel על המפה — useEntity
│   │   ├── EntityDialogs.tsx     # נקודת mount יחידה לדיאלוגים
│   │   └── DeleteEntityDialog.tsx
│   ├── ui/                       # shadcn/ui (Radix, RTL)
│   └── Providers.tsx             # DirectionProvider + QueryClientProvider
├── server/                       # כל קובץ כאן: import 'server-only'
│   ├── db/client.ts
│   ├── db/schema.ts
│   └── entities/
│       ├── entity-repository.ts  # גישה לנתונים
│       └── entity-service.ts     # לוגיקה עסקית
├── lib/
│   ├── validation/entity-schema.ts   # Zod — משותף ללקוח ולשרת
│   ├── validation/search-params.ts   # Zod לפרסור searchParams
│   └── geo/geometry.ts               # toEntityGeometry (עיגול, סגירת טבעת, Zod), geometryBounds
├── stores/
│   ├── selection-store.ts            # Zustand — selected/hovered/focusRequest/tilesVersion
│   └── entity-dialogs-store.ts       # פתיחת דיאלוגים מהטבלה, מה־Side Panel ומה־header
└── types/entity.ts                   # מודלים משותפים
```

## 8. שלבי פיתוח

### שלב 1 — סביבה ותשתית

- הגדרת Next.js ו־TypeScript.
- הגדרת ESLint ו־typecheck.
- הגדרת Docker Compose ל־PostgreSQL/PostGIS ול־Martin.
- הגדרת משתני סביבה.

### שלב 2 — מודל ומיגרציות

- הגדרת Entity.
- מיגרציות PostGIS.
- Seed לנתוני פיתוח.
- בדיקה שהנקודות והפוליגונים נשמרים נכון.

### שלב 3 — שכבת שרת ו־CRUD

- `entity-service` ו־`entity-repository` עם `listEntities` (pagination, filters, sort), `getById`, `create`, `update` ו־`remove`.
- סכמות Zod: `entityInputSchema` ו־`search-params`.
- Server Actions: `createEntity`, `updateEntity` ו־`deleteEntity`, עם `revalidatePath`.
- Route Handler: `GET /api/entities/:id`.
- error handling עקבי: `ActionResult` לשגיאות ולידציה, `error.tsx` לשגיאות לא צפויות.

### שלב 4 — טבלה

- `page.tsx` כ־Server Component שקורא את `searchParams`.
- חיפוש (עם debounce), סינון ו־sorting דרך ה־URL.
- Pagination מצד שרת.
- בחירת שורה.
- dialogs ליצירה, עריכה ומחיקה.

### שלב 5 — מפה

- הוספת MapLibre.
- הצגת נקודות ופוליגונים.
- Popup או Side Panel.
- חיבור בחירה למצב משותף.

### שלב 6 — vector tiles ו־clusters

- הגדרת Martin sources.
- טעינת MVT.
- clusters לנקודות.
- פירוק לפי zoom.
- simplified polygons לפי רמת zoom.

### שלב 7 — עורך גיאומטריה

- ציור נקודה.
- ציור פוליגון.
- עריכת פוליגון ו־נקודה.
- validation של GeoJSON.

### שלב 8 — ביצועים ובדיקות

- Seed של 100,000–1,000,000 ישויות.
- בדיקת viewport ו־filtering.
- בדיקות API ו־UI.
- מדידה של זמן טעינה ו־render.
- בוצע: `pnpm bench`, בדיקות E2E ב־Playwright (`pnpm test:e2e`). התוצאות והשינויים מתועדים ב־[PERFORMANCE.md](PERFORMANCE.md).

## 9. אסטרטגיית Clustering

- ה־clustering מתבצע בשרת (PostGIS), כי ה־clustering המובנה של MapLibre עובד רק על GeoJSON בדפדפן.
- מתחת ל־zoom 14: כל הישויות מקובצות ב־grid גלובלי של 8×8 תאים לאריח (כ־64px). פוליגונים נספרים לפי נקודה מייצגת (`ST_PointOnSurface`), שנשמרת מראש בעמודה `anchor` (Web Mercator, generated). תא עם ישות אחת מחזיר את הישות עצמה, ותא עם כמה ישויות מחזיר cluster עם `point_count` ו־bbox.
- הספירות לא מחושבות מכל הרשומות בכל בקשה: טבלת `entity_grid_cells` מחזיקה ספירות, סכומים וגבולות לכל תא × קטגוריה × סטטוס בשתי רמות (תאי zoom 11 לזומים 0–11, ותאי zoom 13 לזומים 12–13). triggers שומרים עליה מדויקת.
- מ־zoom 14: נקודות בודדות ופוליגונים כצורות, מפושטים בכחצי פיקסל (`ST_Simplify`).
- ה־grid גלובלי, ולכן תאים לא נחתכים בגבולות אריחים. כל ישות נספרת באריח אחד בלבד: זה שמכיל את הנקודה המייצגת שלה.
- לחיצה על cluster מבצעת `fitBounds` ל־bbox שלו, כך שהוא מתפרק.
- בעת שינוי viewport נטענים רק האריחים הנחוצים לתצוגה.
- ב־1M ישויות כל אריח נוצר בפחות מ־60ms (ראו [PERFORMANCE.md](PERFORMANCE.md)).

## 10. RTL ו־UX

- הוספת `dir="rtl"` ושפת עברית במסך.
- תמיכה ב־fonts עבריים.
- שמירה על labels, pagination ו־sorting בכיוון RTL תקין.
- יישור מפה וטבלה משמאל לימין לא משפיע על השפה של ה־Map UI.
- הצד הנבחר תמיד נשמר ברור באמצעות outline/הארה.

## 11. בדיקות קבלה

1. ניתן ליצור, לערוך ולמחוק ישויות.
2. נקודה ופוליגון נשמרים ב־PostGIS ונראים במפה.
3. Pagination מחזיר כמות נכונה של רשומות וסך הכול.
4. חיפוש ו־filters עובדים יחד בלי סטיית עמודים.
5. בחירה בטבלה מסמנת ישות במפה ומציג פרטים.
6. בחירה במפה מסמנת את השורה המתאימה, אם היא בטבלה.
7. Clusters מתפרקים באיטרציות zoom נכונות.
8. לא כל סט הנתונים נטען כשמזיזים את המפה.
9. המערכת מספקת loading ו־empty/error states עקביים.
10. נפח בדיקה של לפחות 100,000 ישויות נשאר עובד וחלק.

## 12. הרחבות עתידיות

- Authentication והרשאות לפי תפקיד.
- מצב "Table within current viewport".
- עדכונים בזמן אמת.
- Bulk operations.
- ייצוא CSV/GeoJSON.
- עריכת ישויות נפוצה.
- Audit log.
- ניהול שכבות מפה.
- תמיכה במספר מפות בסיס וסגנונות.

</div>
