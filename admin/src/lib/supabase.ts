import { createClient } from '@supabase/supabase-js';
import {
  PropertyItem,
  UserProfile,
  ListingRequest,
  ClaimRequest,
  VerificationRequest,
  StudentBooking,
  Appointment,
  ReviewItem,
  PropertyReport,
  AdminNotification,
  AdminActivityLog,
  AreaItem,
  SystemSetting,
  OwnerPropertyImage,
  PropertyType
} from '../types';

export const SUPABASE_URL =
  "https://idurlccrarznnnqixxsd.supabase.co";

export const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlkdXJsY2NyYXJ6bm5ucWl4eHNkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc5ODY3NTgsImV4cCI6MjEwMzU2Mjc1OH0.pq_rza98twL-SETqm_6TGNzsPCkVJxwjocFUeLB1yMA";

export const ADMIN_EMAIL =
  "studenthubhelpp@gmail.com";

export const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      // Keep Director auth isolated from public-site/student/owner Supabase clients
      // that share this browser origin and otherwise use the same default storage key.
      storageKey: 'shh-director-admin-auth-v1',
      detectSessionInUrl: false,
      experimental: { passkey: true },
    },
  }
);

export const propertyConfig: Record<
  PropertyType,
  {
    title: string;
    singular: string;
    category: string;
    icon: string;
  }
> = {
  hostels: {
    title: "Hostels & PGs",
    singular: "Hostel / PG",
    category: "Hostel",
    icon: "Hotel",
  },
  tiffins: {
    title: "Tiffin & Mess Services",
    singular: "Tiffin / Mess",
    category: "Tiffin",
    icon: "Utensils",
  },
  libraries: {
    title: "24/7 Study Libraries",
    singular: "Library",
    category: "Library",
    icon: "BookOpen",
  },
  cafes: {
    title: "Student Cafes",
    singular: "Cafe",
    category: "Cafe",
    icon: "Coffee",
  },
  bookstores: {
    title: "Bookstores & Stationery",
    singular: "Bookstore",
    category: "Bookstore",
    icon: "Store",
  },
};

export const PROPERTY_TABLE_COLUMNS: Record<PropertyType, string[]> = {
  hostels: [
    'id',
    'name',
    'category',
    'area',
    'address',
    'phone',
    'timing',
    'facilities',
    'rating',
    'image',
    'owner_id',
    'type',
    'owner_name',
    'whatsapp',
    'email',
    'city',
    'pincode',
    'latitude',
    'longitude',
    'monthly_rent',
    'security_deposit',
    'room_types',
    'food_available',
    'food_type',
    'description',
    'verified',
    'status',
    'slug',
    'created_at',
    'total_beds',
    'available_beds',
    'images',
    'room_sharing',
    'attached_bathroom',
    'ac_available',
    'wifi',
    'electricity_included',
    'water_available',
    'laundry',
    'parking',
    'mess_available',
    'mess_charge',
    'rules',
    'landmark',
    'nearby_coaching',
    'google_maps_url',
    'last_verified',
    'last_verified_at',
    'updated_at',
    'property_id',
    'price',
    'monthly_fee',
    'monthly_rent_range'
  ],

  tiffins: [
    'id',
    'name',
    'category',
    'area',
    'address',
    'phone',
    'timing',
    'facilities',
    'rating',
    'image',
    'owner_id',
    'owner_name',
    'whatsapp',
    'city',
    'service_area',
    'meal_type',
    'food_type',
    'plan_type',
    'price',
    'delivery_available',
    'delivery_charge',
    'menu',
    'timings',
    'description',
    'verified',
    'status',
    'slug',
    'breakfast_available',
    'lunch_available',
    'dinner_available',
    'monthly_plan',
    'weekly_plan',
    'daily_plan',
    'jain_food',
    'home_delivery',
    'subscription_available',
    'custom_meal',
    'google_maps_url',
    'email',
    'created_at',
    'images',
    'updated_at',
    'property_id',
    'monthly_fee',
    'landmark',
    'nearby_coaching'
  ],

  libraries: [
    'id',
    'name',
    'category',
    'area',
    'address',
    'phone',
    'timing',
    'facilities',
    'rating',
    'image',
    'owner_id',
    'owner_name',
    'whatsapp',
    'city',
    'latitude',
    'longitude',
    'library_type',
    'monthly_fee',
    'daily_fee',
    'open_24_hours',
    'seating_capacity',
    'available_seats',
    'ac_available',
    'wifi',
    'charging_point',
    'locker',
    'parking',
    'newspaper',
    'separate_cabin',
    'girls_section',
    'boys_section',
    'power_backup',
    'water',
    'cctv',
    'description',
    'google_maps_url',
    'verified',
    'status',
    'slug',
    'email',
    'created_at',
    'images',
    'pincode',
    'updated_at',
    'property_id',
    'price',
    'landmark',
    'nearby_coaching'
  ],

  cafes: [
    'id',
    'name',
    'category',
    'area',
    'address',
    'phone',
    'timing',
    'facilities',
    'rating',
    'image',
    'owner_id',
    'owner_name',
    'whatsapp',
    'email',
    'city',
    'latitude',
    'longitude',
    'cuisine',
    'price_range',
    'opening_time',
    'closing_time',
    'weekly_off',
    'delivery',
    'takeaway',
    'menu',
    'description',
    'seating_capacity',
    'wifi',
    'ac',
    'parking',
    'online_order',
    'upi_payment',
    'google_maps_url',
    'verified',
    'status',
    'slug',
    'created_at',
    'images',
    'pincode',
    'updated_at',
    'property_id',
    'price',
    'monthly_fee',
    'landmark',
    'nearby_coaching'
  ],

  bookstores: [
    'id',
    'name',
    'category',
    'area',
    'address',
    'phone',
    'timing',
    'facilities',
    'rating',
    'owner_id',
    'image',
    'owner_name',
    'whatsapp',
    'email',
    'city',
    'latitude',
    'longitude',
    'categories',
    'classes',
    'competitive_books',
    'stationery',
    'second_hand_books',
    'book_rental',
    'online_order',
    'home_delivery',
    'exam_books',
    'school_books',
    'college_books',
    'ncert_books',
    'photocopy',
    'printing',
    'lamination',
    'spiral_binding',
    'notes_available',
    'opening_time',
    'closing_time',
    'weekly_off',
    'description',
    'google_maps_url',
    'verified',
    'status',
    'slug',
    'created_at',
    'images',
    'pincode',
    'updated_at',
    'property_id',
    'price',
    'monthly_fee',
    'landmark',
    'nearby_coaching'
  ],
};

export function getPropertyTableColumns(
  type: PropertyType
): string[] {
  return (
    PROPERTY_TABLE_COLUMNS[type] ||
    PROPERTY_TABLE_COLUMNS.hostels
  );
}

export function sanitizePropertyForTable(
  property: PropertyItem,
  type: PropertyType
): Record<string, any> {
  const allowed = new Set(
    getPropertyTableColumns(type)
  );

  const out: Record<string, any> = {};

  for (const key of allowed) {
    if (
      !Object.prototype.hasOwnProperty.call(
        property,
        key
      )
    ) {
      continue;
    }

    let value = (property as any)[key];

    if (value === undefined) {
      continue;
    }

    if (
      type === 'hostels' &&
      key === 'room_types' &&
      typeof value === 'string'
    ) {
      value = value.trim()
        ? value
            .split(',')
            .map((v: string) => v.trim())
            .filter(Boolean)
        : [];
    }

    out[key] = value;
  }

  return out;
}

export const MASTER_TYPES: PropertyType[] = [
  "hostels",
  "tiffins",
  "libraries",
  "cafes",
  "bookstores",
];

/* =========================================================
   COMMON HELPERS
========================================================= */

export function normalizePhone(
  v: string | number | undefined | null
): string {
  const d = String(v ?? "").replace(/\D/g, "");

  return d.length >= 10
    ? d.slice(-10)
    : d;
}

export function firstVal<T = any>(
  o: any,
  keys: string[],
  fallback: T = "" as any
): T {
  if (!o) {
    return fallback;
  }

  for (const k of keys) {
    if (
      Object.prototype.hasOwnProperty.call(o, k) &&
      o[k] !== null &&
      o[k] !== undefined &&
      String(o[k]) !== ""
    ) {
      return o[k];
    }
  }

  return fallback;
}

export function propOwnerId(
  x: PropertyItem
): string {
  return String(
    firstVal(
      x,
      ["owner_id", "ownerId", "user_id"],
      ""
    )
  );
}

export function propStatus(
  x: PropertyItem
): string {
  return String(
    firstVal(
      x,
      [
        "status",
        "listing_status",
        "state"
      ],
      "active"
    ) || "active"
  ).toLowerCase();
}

export function propVerified(
  x: PropertyItem
): boolean {
  if (!x) {
    return false;
  }

  const values: any[] = [
    (x as any).verified,
    (x as any).is_verified,
    (x as any).verification_status,
    (x as any).is_approved,
  ];

  return values.some((v) => {
    if (v === true || v === 1) {
      return true;
    }

    const s = String(v ?? "")
      .trim()
      .toLowerCase();

    return [
      "true",
      "1",
      "verified",
      "approved",
      "accepted",
    ].includes(s);
  });
}

export function propFeatured(
  x: PropertyItem
): boolean {
  const v: any = firstVal(
    x,
    ["featured", "is_featured"],
    false
  );

  if (v === true || v === 1) {
    return true;
  }

  const s = String(v ?? "")
    .trim()
    .toLowerCase();

  return (
    s === "true" ||
    s === "1"
  );
}

export function propViews(
  x: PropertyItem
): number {
  const v = Number(
    firstVal(
      x,
      [
        "views",
        "view_count",
        "total_views",
        "visits"
      ],
      0
    )
  );

  return Number.isFinite(v)
    ? v
    : 0;
}

export function propBookings(
  x: PropertyItem
): number {
  const v = Number(
    firstVal(
      x,
      [
        "bookings",
        "booking_count",
        "total_bookings"
      ],
      0
    )
  );

  return Number.isFinite(v)
    ? v
    : 0;
}

export function propReviews(
  x: PropertyItem
): number {
  const v = Number(
    firstVal(
      x,
      [
        "review_count",
        "reviews_count"
      ],
      0
    )
  );

  return Number.isFinite(v)
    ? v
    : 0;
}

export function propRating(
  x: PropertyItem
): number {
  const v = Number(
    firstVal(
      x,
      [
        "rating",
        "average_rating",
        "avg_rating"
      ],
      0
    )
  );

  return Number.isFinite(v)
    ? v
    : 0;
}

export function dateCreated(
  x: any
): string | null {
  return firstVal(
    x,
    [
      "created_at",
      "createdAt",
      "submitted_at",
      "date"
    ],
    null
  );
}

export function fmtDate(
  v: string | null | undefined
): string {
  if (!v) {
    return "—";
  }

  const d = new Date(v);

  return isNaN(d.getTime())
    ? "—"
    : d.toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      });
}

export function shortDate(
  v: string | null | undefined
): string {
  if (!v) {
    return "—";
  }

  const d = new Date(v);

  return isNaN(d.getTime())
    ? "—"
    : d.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
}

export function exportToCSV(
  data: any[],
  filename: string
) {
  if (!data || !data.length) {
    return;
  }

  const allKeys = Array.from(
    new Set(
      data.flatMap((item) =>
        Object.keys(item)
      )
    )
  );

  const csvHeaders = allKeys
    .map(
      (k) =>
        `"${String(k).replace(/"/g, '""')}"`
    )
    .join(",");

  const csvRows = data.map((item) => {
    return allKeys
      .map((k) => {
        const val = item[k];

        const str =
          typeof val === "object"
            ? JSON.stringify(val)
            : String(val ?? "");

        return `"${str.replace(
          /"/g,
          '""'
        )}"`;
      })
      .join(",");
  });

  const csvContent = [
    csvHeaders,
    ...csvRows,
  ].join("\r\n");

  const blob = new Blob(
    [csvContent],
    {
      type: "text/csv;charset=utf-8;",
    }
  );

  const url =
    URL.createObjectURL(blob);

  const link =
    document.createElement("a");

  link.setAttribute(
    "href",
    url
  );

  link.setAttribute(
    "download",
    `studenthubhelp-${filename}-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`
  );

  document.body.appendChild(link);

  link.click();

  document.body.removeChild(link);

  URL.revokeObjectURL(url);
}

/* =========================================================
   TABLE MAP
========================================================= */

const PROPERTY_TABLES = [
  "hostels",
  "tiffins",
  "libraries",
  "cafes",
  "bookstores",
] as const;

type PropertyTable =
  (typeof PROPERTY_TABLES)[number];

function isPropertyTable(
  value: string
): value is PropertyTable {
  return (
    PROPERTY_TABLES as readonly string[]
  ).includes(value);
}

function getTableNameForCategory(
  category?: string
): PropertyTable {
  const c = String(
    category || "hostel"
  )
    .toLowerCase()
    .trim();

  if (
    c.includes("tiffin") ||
    c.includes("mess")
  ) {
    return "tiffins";
  }

  if (c.includes("library")) {
    return "libraries";
  }

  if (c.includes("cafe")) {
    return "cafes";
  }

  if (
    c.includes("book") ||
    c.includes("stationery")
  ) {
    return "bookstores";
  }

  return "hostels";
}

/* =========================================================
   PROPERTY NORMALIZATION
   IMPORTANT:
   Raw DB fields are preserved.
   _source_table is the authoritative
   source for admin-side category identity.
========================================================= */

function normalizeProperty(
  row: any,
  table: PropertyTable
): PropertyItem {
  const categoryMap: Record<
    PropertyTable,
    string
  > = {
    hostels: "Hostel",
    tiffins: "Tiffin",
    libraries: "Library",
    cafes: "Cafe",
    bookstores: "Bookstore",
  };

  return {
    ...row,

    category:
      row.category ||
      categoryMap[table],

    _source_table: table,

    _source_id: row.id,
  } as PropertyItem;
}

/* =========================================================
   PAGINATED SUPABASE HELPER
   Supabase/PostgREST commonly caps a response
   at 1000 rows. This helper keeps requesting
   pages until all rows are received.
========================================================= */

async function fetchAllRows(
  table: string,
  options?: {
    orderColumn?: string;
    ascending?: boolean;
    pageSize?: number;
  }
): Promise<{
  data: any[];
  error: any;
}> {
  const pageSize =
    options?.pageSize || 1000;

  const orderColumn =
    options?.orderColumn;

  const ascending =
    options?.ascending ?? false;

  let from = 0;

  const allRows: any[] = [];

  while (true) {
    let query: any = supabase
      .from(table)
      .select("*")
      .range(
        from,
        from + pageSize - 1
      );

    if (orderColumn) {
      query = query.order(
        orderColumn,
        {
          ascending,
        }
      );
    }

    const {
      data,
      error,
    } = await query;

    if (error) {
      return {
        data: allRows,
        error,
      };
    }

    const rows = Array.isArray(data)
      ? data
      : [];

    allRows.push(...rows);

    /*
     * Less than one full page means
     * there are no more records.
     */
    if (rows.length < pageSize) {
      break;
    }

    from += pageSize;
  }

  return {
    data: allRows,
    error: null,
  };
}

/* =========================================================
   REAL SUPABASE DATA LOADER
========================================================= */

export async function fetchAllDataFromSupabase() {
  const result = {
    properties: [] as PropertyItem[],
    students: [] as UserProfile[],
    owners: [] as UserProfile[],
    listingRequests: [] as ListingRequest[],
    claimRequests: [] as ClaimRequest[],
    verificationRequests:
      [] as VerificationRequest[],
    bookings: [] as StudentBooking[],
    reviews: [] as ReviewItem[],
    reports: [] as PropertyReport[],
    mediaImages:
      [] as OwnerPropertyImage[],
    areas: [] as AreaItem[],
    notifications:
      [] as AdminNotification[],
    activityLogs:
      [] as AdminActivityLog[],
    settings:
      [] as SystemSetting[],
    loadErrors: [] as string[],
    connectionOk: true,
  };

  if (!supabase) {
    throw new Error(
      "Supabase client is not configured."
    );
  }

  /*
   * Every table is loaded independently.
   *
   * IMPORTANT:
   * Listing requests use pagination so
   * 1000-row PostgREST limits cannot
   * silently hide records.
   */

  const [
    hostelsRes,
    tiffinsRes,
    librariesRes,
    cafesRes,
    bookstoresRes,
    profilesRes,
    listingRequestsRes,
    claimRequestsRes,
    verificationRequestsRes,
    bookingsRes,
    reviewsRes,
    reportsRes,
    areasRes,
  ] = await Promise.all([
    fetchAllRows(
      "hostels",
      {
        pageSize: 1000,
      }
    ),

    fetchAllRows(
      "tiffins",
      {
        pageSize: 1000,
      }
    ),

    fetchAllRows(
      "libraries",
      {
        pageSize: 1000,
      }
    ),

    fetchAllRows(
      "cafes",
      {
        pageSize: 1000,
      }
    ),

    fetchAllRows(
      "bookstores",
      {
        pageSize: 1000,
      }
    ),

    fetchAllRows(
      "profiles",
      {
        pageSize: 1000,
      }
    ),

    /*
     * THIS IS THE IMPORTANT FIX.
     *
     * Previously:
     * .limit(1000)
     *
     * Now:
     * fetchAllRows() -> 1000 + 1000 + ...
     *
     * So all listing_requests are loaded.
     */
    fetchAllRows(
      "listing_requests",
      {
        orderColumn: "created_at",
        ascending: false,
        pageSize: 1000,
      }
    ),

    fetchAllRows(
      "claim_requests",
      {
        orderColumn: "created_at",
        ascending: false,
        pageSize: 1000,
      }
    ),

    fetchAllRows(
      "verification_requests",
      {
        orderColumn: "created_at",
        ascending: false,
        pageSize: 1000,
      }
    ),

    fetchAllRows(
      "student_bookings",
      {
        orderColumn: "created_at",
        ascending: false,
        pageSize: 1000,
      }
    ),

    fetchAllRows(
      "reviews",
      {
        orderColumn: "created_at",
        ascending: false,
        pageSize: 1000,
      }
    ),

    fetchAllRows(
      "property_reports",
      {
        orderColumn: "created_at",
        ascending: false,
        pageSize: 1000,
      }
    ),

    fetchAllRows(
      "areas",
      {
        orderColumn: "name",
        ascending: true,
        pageSize: 1000,
      }
    ),
  ]);

  /* =======================================================
     ERROR REPORTING
  ======================================================= */

  const responses: Array<
    [string, any]
  > = [
    ["hostels", hostelsRes],
    ["tiffins", tiffinsRes],
    ["libraries", librariesRes],
    ["cafes", cafesRes],
    ["bookstores", bookstoresRes],
    ["profiles", profilesRes],
    [
      "listing_requests",
      listingRequestsRes,
    ],
    [
      "claim_requests",
      claimRequestsRes,
    ],
    [
      "verification_requests",
      verificationRequestsRes,
    ],
    [
      "student_bookings",
      bookingsRes,
    ],
    ["reviews", reviewsRes],
    [
      "property_reports",
      reportsRes,
    ],
    ["areas", areasRes],
  ];

  for (const [
    table,
    response,
  ] of responses) {
    if (response?.error) {
      const message = String(response.error.message || "Unknown Supabase error");
      result.loadErrors.push(`${table}: ${message}`);
      console.warn(
        `Supabase ${table} query failed:`,
        message
      );
    }
  }

  // A partial result is still useful to render, but must never be
  // reported as a fully healthy database connection.
  result.connectionOk = result.loadErrors.length === 0;

  /* =======================================================
     REAL PROPERTIES
  ======================================================= */

  const hostels =
    Array.isArray(hostelsRes.data)
      ? hostelsRes.data
      : [];

  const tiffins =
    Array.isArray(tiffinsRes.data)
      ? tiffinsRes.data
      : [];

  const libraries =
    Array.isArray(librariesRes.data)
      ? librariesRes.data
      : [];

  const cafes =
    Array.isArray(cafesRes.data)
      ? cafesRes.data
      : [];

  const bookstores =
    Array.isArray(bookstoresRes.data)
      ? bookstoresRes.data
      : [];

  result.properties = [
    ...hostels.map((row) =>
      normalizeProperty(
        row,
        "hostels"
      )
    ),

    ...tiffins.map((row) =>
      normalizeProperty(
        row,
        "tiffins"
      )
    ),

    ...libraries.map((row) =>
      normalizeProperty(
        row,
        "libraries"
      )
    ),

    ...cafes.map((row) =>
      normalizeProperty(
        row,
        "cafes"
      )
    ),

    ...bookstores.map((row) =>
      normalizeProperty(
        row,
        "bookstores"
      )
    ),
  ];

  /* =======================================================
     REAL PROFILES
  ======================================================= */

  const profiles =
    Array.isArray(profilesRes.data)
      ? profilesRes.data
      : [];

  result.students =
    profiles.filter(
      (profile: any) =>
        String(profile.role || "")
          .toLowerCase() ===
        "student"
    ) as UserProfile[];

  try {
    const directory = await fetchAdminStudentDirectory();
    const directoryById = new Map(directory.map((student: any) => [String(student.id), student]));
    result.students = result.students.map((student) => ({
      ...student,
      ...(directoryById.get(String(student.id)) || {}),
    }));
  } catch (error: any) {
    result.loadErrors.push(`student_directory: ${error?.message || "Unable to load student profile details"}`);
    result.connectionOk = false;
    console.warn("Admin student directory enrichment failed:", error?.message || error);
  }

  result.owners =
    profiles.filter(
      (profile: any) =>
        String(profile.role || "")
          .toLowerCase() ===
        "owner"
    ) as UserProfile[];

  /* =======================================================
     REAL REQUESTS
  ======================================================= */

  result.listingRequests =
    Array.isArray(
      listingRequestsRes.data
    )
      ? (
          listingRequestsRes.data
        ) as ListingRequest[]
      : [];

  result.claimRequests =
    Array.isArray(
      claimRequestsRes.data
    )
      ? (
          claimRequestsRes.data
        ) as ClaimRequest[]
      : [];

  result.verificationRequests =
    Array.isArray(
      verificationRequestsRes.data
    )
      ? (
          verificationRequestsRes.data
        ) as VerificationRequest[]
      : [];

  result.bookings =
    Array.isArray(
      bookingsRes.data
    )
      ? (
          bookingsRes.data
        ) as StudentBooking[]
      : [];

  result.reviews =
    Array.isArray(
      reviewsRes.data
    )
      ? (
          reviewsRes.data
        ) as ReviewItem[]
      : [];

  result.reports =
    Array.isArray(
      reportsRes.data
    )
      ? (
          reportsRes.data
        ) as PropertyReport[]
      : [];

  result.areas =
    Array.isArray(
      areasRes.data
    )
      ? (
          areasRes.data
        ) as AreaItem[]
      : [];

  /*
   * No settings table is queried here
   * because it is not part of the confirmed
   * live schema.
   */
  result.settings = [];

  /* =======================================================
     FINAL DEBUG SUMMARY
  ======================================================= */

  console.log(
    "StudentHubHelp REAL SUPABASE DATA:",
    {
      properties:
        result.properties.length,

      hostels:
        hostels.length,

      tiffins:
        tiffins.length,

      libraries:
        libraries.length,

      cafes:
        cafes.length,

      bookstores:
        bookstores.length,

      students:
        result.students.length,

      owners:
        result.owners.length,

      listingRequests:
        result.listingRequests.length,

      claimRequests:
        result.claimRequests.length,

      verificationRequests:
        result.verificationRequests.length,

      bookings:
        result.bookings.length,

      reviews:
        result.reviews.length,

      reports:
        result.reports.length,

      areas:
        result.areas.length,
    }
  );

  return result;
}

/* =========================================================
   PROPERTY TABLE RESOLUTION
   _source_table ALWAYS GETS PRIORITY.
========================================================= */

function getPropertyTable(
  property?: PropertyItem
): PropertyTable {
  const sourceTable = String(
    (property as any)?._source_table || ""
  )
    .trim()
    .toLowerCase();

  if (isPropertyTable(sourceTable)) {
    return sourceTable;
  }

  return getTableNameForCategory(
    (property as any)?.category
  );
}

/* =========================================================
   PROPERTY VERIFICATION
========================================================= */

export async function fetchAppointments(): Promise<Appointment[]> {
  const { data, error } = await supabase.from('appointments').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return (Array.isArray(data) ? data : []) as Appointment[];
}

export async function updateAppointment(id: string | number, patch: Partial<Appointment>): Promise<Appointment> {
  const { data, error } = await supabase.from('appointments').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id).select('*').single();
  if (error) throw error;
  return data as Appointment;
}

export async function updatePropertyVerification(
  id: string | number,
  nextVerified: boolean,
  category?: string
) {
  if (!supabase) {
    throw new Error(
      "Supabase client is not configured."
    );
  }

  const table =
    getTableNameForCategory(category);

  const { error } =
    await supabase
      .from(table)
      .update({
        verified: nextVerified,
      })
      .eq("id", id);

  if (error) {
    console.error(
      "Supabase verification update failed:",
      error.message
    );

    throw new Error(
      error.message
    );
  }

  return true;
}

/* =========================================================
   USER STATUS
========================================================= */

export async function toggleUserDisabledState(
  userId: string | number,
  nextDisabled: boolean
) {
  if (!supabase) {
    throw new Error(
      "Supabase client is not configured."
    );
  }

  const nextStatus =
    nextDisabled
      ? "disabled"
      : "active";

  const { error } =
    await supabase
      .from("profiles")
      .update({
        status: nextStatus,
      })
      .eq("id", userId);

  if (error) {
    console.error(
      "Supabase profile status update failed:",
      error.message
    );

    throw new Error(
      error.message
    );
  }

  return true;
}

/* =========================================================
   SAVE / UPDATE PROPERTY
========================================================= */

export async function savePropertyToSupabase(
  property: PropertyItem
): Promise<PropertyItem> {
  if (!supabase) {
    throw new Error(
      "Supabase client is not configured."
    );
  }

  /*
   * IMPORTANT:
   *
   * _source_table is authoritative for
   * existing records.
   *
   * This prevents a hostel category such as:
   * "Boy PG"
   * "Girls"
   * "Boys"
   * "Girl PG"
   *
   * from being interpreted incorrectly.
   */

  const table =
    getPropertyTable(property);

  const type: PropertyType =
    table;

  /*
   * Do NOT send UI-only helper fields
   * back to Supabase.
   */

  const {
    _source_table,
    _source_id,
    ...rawProperty
  } = property as any;

  const payload =
    sanitizePropertyForTable(
      {
        ...rawProperty,
        updated_at:
          new Date().toISOString(),
      } as PropertyItem,
      type
    );

  /* =======================================================
     EXISTING PROPERTY
     UPDATE exact record.
  ======================================================= */

  if (
    property.id !== undefined &&
    property.id !== null &&
    property.id !== ""
  ) {
    const {
      data,
      error,
    } = await supabase
      .from(table)
      .update(payload)
      .eq("id", property.id)
      .select()
      .single();

    if (error) {
      console.error(
        `Supabase ${table} update failed:`,
        error.message
      );

      throw new Error(
        error.message
      );
    }

    return normalizeProperty(
      data,
      table
    );
  }

  /* =======================================================
     NEW PROPERTY
     INSERT without manually inventing
     an ID. Database handles identity IDs
     where applicable.
  ======================================================= */

 const {
  data,
  error,
} = await supabase
  .from(table)
  .insert({
    ...payload,
    status: "active",
  })
  .select()
  .single();

  if (error) {
    console.error(
      `Supabase ${table} insert failed:`,
      error.message
    );

    throw new Error(
      error.message
    );
  }

  return normalizeProperty(
    data,
    table
  );
}

/* =========================================================
   DELETE PROPERTY
========================================================= */

export async function deletePropertyFromSupabase(
  id: string | number,
  category?: string
) {
  if (!supabase) {
    throw new Error(
      "Supabase client is not configured."
    );
  }

  const table =
    getTableNameForCategory(category);

  const { error } =
    await supabase
      .from(table)
      .delete()
      .eq("id", id);

  if (error) {
    console.error(
      `Supabase ${table} delete failed:`,
      error.message
    );

    throw new Error(
      error.message
    );
  }

  return true;
}


/* =========================================================
   SECURE ADMIN STUDENT 360 PROFILE
========================================================= */

export async function fetchAdminStudent360Profile(studentId: string) {
  if (!studentId) throw new Error("Student ID is required.");

  const { data, error } = await supabase.rpc("admin_get_student_360", {
    p_student_id: studentId,
  });

  if (error) throw error;
  if (!data || typeof data !== "object" || !(data as any).profile) {
    throw new Error("Student profile data is unavailable.");
  }

  const payload = data as Record<string, any>;
  let avatarUrl: string | null = null;
  const avatarPath = String(payload.details?.avatar_path || "").trim();

  if (avatarPath) {
    const { data: signed, error: avatarError } = await supabase.storage
      .from("student-avatars")
      .createSignedUrl(avatarPath, 15 * 60);
    if (!avatarError) avatarUrl = signed?.signedUrl || null;
    else console.warn("Student avatar could not be signed:", avatarError.message);
  }

  return { ...payload, avatar_url: avatarUrl };
}


/* =========================================================
   ADMIN STUDENT DIRECTORY + PRIVATE AVATARS
========================================================= */

export async function fetchAdminStudentDirectory() {
  const { data, error } = await supabase.rpc("admin_list_student_directory");
  if (error) throw error;

  const students = Array.isArray(data) ? data : [];
  return Promise.all(students.map(async (student: any) => {
    const avatarPath = String(student.details?.avatar_path || "").trim();
    if (!avatarPath) return { ...student, avatar_url: null };

    const { data: signed, error: avatarError } = await supabase.storage
      .from("student-avatars")
      .createSignedUrl(avatarPath, 15 * 60);

    if (avatarError) {
      console.warn("Student directory avatar could not be signed:", avatarError.message);
      return { ...student, avatar_url: null };
    }

    return { ...student, avatar_url: signed?.signedUrl || null };
  }));
}


export async function updateAdminStudent360Profile(
  studentId: string,
  profilePatch: Record<string, unknown>,
  detailsPatch: Record<string, unknown>,
  preferencesPatch: Record<string, unknown> = {}
) {
  const { error } = await supabase.rpc("admin_update_student_360", {
    p_student_id: studentId,
    p_profile_patch: profilePatch,
    p_details_patch: detailsPatch,
    p_preferences_patch: preferencesPatch,
  });
  if (error) throw error;
  return fetchAdminStudent360Profile(studentId);
}


/* =========================================================
   SECURE ADMIN OWNER 360 PROFILE
========================================================= */

export async function fetchAdminOwner360Profile(ownerId: string) {
  if (!ownerId) throw new Error("Owner ID is required.");

  const { data, error } = await supabase.rpc("admin_get_owner_360", {
    p_owner_id: ownerId,
  });
  if (error) throw error;
  if (!data || typeof data !== "object" || !(data as any).profile) {
    throw new Error("Owner profile data is unavailable.");
  }

  const payload = data as Record<string, any>;
  const { data: notesData, error: notesError } = await supabase.rpc("admin_list_owner_notes", {
    p_owner_id: ownerId,
  });
  if (notesError) throw notesError;
  const signPrivateImage = async (path: unknown) => {
    const value = String(path || "").trim();
    if (!value) return null;
    const { data: signed, error: signError } = await supabase.storage
      .from("owner-profile-media")
      .createSignedUrl(value, 15 * 60);
    if (signError) {
      console.warn("Owner profile media could not be signed:", signError.message);
      return null;
    }
    return signed?.signedUrl || null;
  };

  const [profilePhotoUrl, businessLogoUrl] = await Promise.all([
    signPrivateImage(payload.details?.profile_photo_path),
    signPrivateImage(payload.details?.business_logo_path),
  ]);
  const documents = await Promise.all((Array.isArray(payload.documents) ? payload.documents : []).map(async (document: any) => {
    const path = String(document.storage_path || "").trim();
    if (!path) return { ...document, signed_url: null };
    const { data: signed, error: signedError } = await supabase.storage
      .from("owner-verification-documents")
      .createSignedUrl(path, 15 * 60);
    if (signedError) {
      console.warn("Owner verification document could not be signed:", signedError.message);
      return { ...document, signed_url: null };
    }
    return { ...document, signed_url: signed?.signedUrl || null };
  }));

  return {
    ...payload,
    documents,
    notes: Array.isArray(notesData) ? notesData : [],
    profile_photo_url: profilePhotoUrl,
    business_logo_url: businessLogoUrl,
  };
}

export async function fetchAdminOwnerPropertyForEdit(ownerId: string, propertyId: string, propertyTable: string): Promise<PropertyItem> {
  const allowedTables: PropertyType[] = ['hostels', 'tiffins', 'libraries', 'cafes', 'bookstores'];
  if (!ownerId || !propertyId || !allowedTables.includes(propertyTable as PropertyType)) {
    throw new Error('Invalid linked Owner property reference.');
  }
  const table = propertyTable as PropertyType;
  const { data, error } = await supabase
    .from(table)
    .select('*')
    .eq('id', propertyId)
    .eq('owner_id', ownerId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('This property is no longer linked to the selected Owner or is unavailable.');
  return normalizeProperty(data, table);
}

export async function updateAdminOwner360Profile(
  ownerId: string,
  profilePatch: Record<string, unknown>,
  detailsPatch: Record<string, unknown>
) {
  if (!ownerId) throw new Error("Owner ID is required.");
  const { data, error } = await supabase.rpc("admin_update_owner_360", {
    p_owner_id: ownerId,
    p_profile_patch: profilePatch,
    p_details_patch: detailsPatch,
  });
  if (error) throw error;
  return data;
}

export async function reviewAdminOwnerVerificationDocument(
  documentId: string,
  status: "under_review" | "approved" | "rejected",
  adminNote: string
) {
  if (!documentId) throw new Error("Verification document ID is required.");
  const { data, error } = await supabase.rpc("admin_review_owner_verification_document", {
    p_document_id: documentId,
    p_status: status,
    p_admin_note: adminNote || null,
  });
  if (error) throw error;
  return data;
}


export async function setAdminOwnerAccountStatus(ownerId: string, status: "active" | "disabled", adminNote = "") {
  if (!ownerId) throw new Error("Owner ID is required.");
  const { data, error } = await supabase.rpc("admin_set_owner_account_status", {
    p_owner_id: ownerId,
    p_status: status,
    p_admin_note: adminNote || null,
  });
  if (error) throw error;
  return data;
}


export async function saveAdminOwnerNote(
  ownerId: string,
  note: string,
  noteType: "internal" | "follow_up" | "support",
  followUpAt: string | null,
  isPinned: boolean,
  noteId: string | null = null
) {
  if (!ownerId) throw new Error("Owner ID is required.");
  const { data, error } = await supabase.rpc("admin_save_owner_note", {
    p_owner_id: ownerId,
    p_note: note,
    p_note_type: noteType,
    p_follow_up_at: followUpAt,
    p_is_pinned: isPinned,
    p_note_id: noteId,
  });
  if (error) throw error;
  return data;
}
