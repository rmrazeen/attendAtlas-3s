# AttendAtlas - System Documentation

## Overview

AttendAtlas is a comprehensive employee attendance tracking system built with modern web technologies. It provides organizations with tools to manage employee attendance, leaves, assets, and shifts with role-based access control.

---

## Technology Stack

### Frontend

| Technology | Purpose |
|------------|---------|
| **React 18** | Core UI library for building component-based interfaces |
| **TypeScript** | Type-safe JavaScript for better developer experience |
| **Vite** | Fast build tool and development server |
| **Tailwind CSS** | Utility-first CSS framework for styling |
| **Shadcn/UI** | Pre-built accessible component library |
| **React Router DOM** | Client-side routing |
| **TanStack React Query** | Server state management and caching |
| **Recharts** | Data visualization and charts |
| **date-fns** | Date manipulation utilities |
| **XLSX** | Excel file export functionality |
| **Lucide React** | Icon library |

### Backend (Lovable Cloud / Supabase)

| Technology | Purpose |
|------------|---------|
| **Supabase Auth** | User authentication and session management |
| **Supabase Database (PostgreSQL)** | Data storage with Row Level Security |
| **Supabase Edge Functions** | Serverless functions for admin operations |
| **Row Level Security (RLS)** | Database-level access control |

---

## Core Features

### 1. Authentication System

- **Login-only interface** - No public signup; all accounts created by administrators
- **Role-based access** - Two roles: `admin` and `employee`
- **Session management** - Automatic token refresh via Supabase Auth
- **Default admin account** - `admin@attendatlas.com` for initial setup

### 2. Multi-Shift Management

The system supports multiple shifts per employee with intelligent shift detection.

#### How Shift Detection Works

```
┌─────────────────────────────────────────────────────────────────┐
│                    SHIFT TRANSITION LOGIC                        │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  Shift A: 9:00 AM                     Shift B: 5:00 PM          │
│  Transition Window: 30 min            Transition Window: 30 min │
│                                                                  │
│  ──────|──────|──────────────────────|──────|───────────────    │
│     8:30   9:00                    4:30   5:00                  │
│     ↑        ↑                      ↑       ↑                   │
│   Window   Shift A                Window  Shift B               │
│   Start    Starts                 Start   Starts                │
│                                                                  │
│  If current time is 8:45 AM → Shift A applies                   │
│  If current time is 4:45 PM → Shift B applies                   │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

**Key Points:**
- Each shift has a configurable `transition_window_minutes` (default: 30)
- The shift becomes active starting from `(shift_start - transition_window)`
- System uses **current time + transition windows** (NOT priority) to determine active shift
- Priority is only used as a tiebreaker if windows overlap

#### Shift Configuration Fields

| Field | Description |
|-------|-------------|
| `name` | Display name for the shift |
| `start_time` | Shift start time (HH:mm) |
| `end_time` | Shift end time (HH:mm) |
| `late_threshold_minutes` | Grace period after start time before marking as late |
| `early_leave_threshold_minutes` | Time before end to consider as early leave |
| `transition_window_minutes` | Buffer period before shift starts for check-in |

### 3. Attendance Tracking

#### Check-in/Check-out Flow

1. Employee opens the app
2. System determines applicable shift based on current time and transition windows
3. Employee clicks "Check In"
4. App captures GPS coordinates
5. System validates location against office geofence (if enabled)
6. Status determined: `present` or `late` based on shift timing
7. Attendance record created with timestamp and location

#### Attendance Statuses

| Status | Description |
|--------|-------------|
| `present` | Checked in within allowed time |
| `late` | Checked in after shift start + late threshold |

#### Admin Attendance Management

- **Edit Records**: Modify check-in/out times and status
- **Archive Records**: Remove from active list and reports
- **Restore Records**: Unarchive previously archived records
- **View History**: See all attendance with employee details

### 4. Location Features

#### Geofencing

- Configurable office locations with coordinates and radius
- Can be enabled/disabled via admin settings
- Validates employee location during check-in

#### Reverse Geocoding

- Uses OpenStreetMap Nominatim API
- Converts lat/long coordinates to readable place names
- Displayed in Attendance page and Reports
- Shows "Reconciled" for manual entries

### 5. Leave Management

#### Leave Workflow

```
Employee submits leave request
        ↓
    Status: PENDING
        ↓
Admin reviews request
        ↓
   ┌────┴────┐
   ↓         ↓
APPROVED  REJECTED
```

#### Leave Request Fields

- Start date
- End date
- Reason (optional)
- Status: `pending` | `approved` | `rejected`

### 6. Reconciliation Requests

Allows employees to request corrections for missed check-ins/outs.

#### Request Types

| Type | Description |
|------|-------------|
| `check_in` | Request to add missed check-in |
| `check_out` | Request to add missed check-out |
| `both` | Request for both check-in and check-out |

Upon admin approval, the system automatically creates/updates attendance records with a `reconciliation_note`.

### 7. Asset Management

- CRUD operations for company assets
- Assign/unassign assets to employees
- Track asset serial numbers
- Employees see read-only view of their assigned assets

### 8. Reporting & Export

#### Report Types

| Report | Contents |
|--------|----------|
| Attendance | Employee, date, check-in/out, status, location |
| Leaves | Employee, dates, reason, status |
| Assets | Asset name, serial number, assignee |
| Summary | Aggregated stats per employee |

#### Export Features

- Excel (.xlsx) export for all report types
- Date range filtering
- Employee filtering
- Location names via reverse geocoding

---

## Database Schema

### Core Tables

```
profiles
├── id (UUID, PK)
├── email
├── full_name
├── shift_id (FK → shifts)
├── shift_start
├── shift_end
├── created_at
└── updated_at

shifts
├── id (UUID, PK)
├── name
├── start_time
├── end_time
├── late_threshold_minutes
├── early_leave_threshold_minutes
├── transition_window_minutes
├── is_active
├── created_at
└── updated_at

employee_shifts
├── id (UUID, PK)
├── employee_id (FK → profiles)
├── shift_id (FK → shifts)
├── priority
└── created_at

attendance
├── id (UUID, PK)
├── user_id (FK → auth.users)
├── check_in
├── check_out
├── status (present | late)
├── latitude
├── longitude
├── reconciliation_note
├── is_archived
└── created_at

leaves
├── id (UUID, PK)
├── user_id
├── start_date
├── end_date
├── reason
├── status (pending | approved | rejected)
├── created_at
└── updated_at

reconciliation_requests
├── id (UUID, PK)
├── user_id
├── attendance_id
├── request_type
├── request_date
├── check_in_time
├── check_out_time
├── reason
├── status
├── admin_note
├── created_at
└── updated_at

assets
├── id (UUID, PK)
├── name
├── serial_number
├── assigned_to (FK → profiles)
├── created_at
└── updated_at

user_roles
├── id (UUID, PK)
├── user_id (FK → auth.users)
└── role (admin | employee)

office_locations
├── id (UUID, PK)
├── name
├── latitude
├── longitude
├── radius_meters
├── is_active
└── created_at

feature_permissions
├── id (UUID, PK)
├── feature_key
├── feature_name
├── is_visible_to_employees
├── created_at
└── updated_at

app_settings
├── id (UUID, PK)
├── key
├── value (JSON)
├── created_at
└── updated_at
```

### Row Level Security (RLS)

All tables have RLS enabled with policies based on:
- User's own data access (employees see only their records)
- Admin full access (admins can see/modify all records)
- Public access for certain settings (geofencing config)

---

## Edge Functions

### admin-create-user

**Purpose**: Create new employee accounts without switching the admin's session

**Endpoint**: `POST /functions/v1/admin-create-user`

**Authentication**: Requires admin JWT token

**Payload**:
```json
{
  "email": "employee@company.com",
  "password": "secure_password",
  "fullName": "John Doe",
  "role": "employee",
  "shifts": [
    { "shiftId": "uuid", "priority": 1 }
  ]
}
```

**Why Edge Function?**
When using `supabase.auth.signUp()` from the client, it automatically logs in as the new user, logging out the admin. The Edge Function uses the service role key to create users without affecting the current session.

---

## Admin Dashboard

### Key Metrics

| Metric | Calculation |
|--------|-------------|
| Present Today | Count of non-archived attendance records for today |
| Attendance Rate | (Present Today / Total Non-Admin Employees) × 100 |
| Late Arrivals | Count of `status = 'late'` for today |
| Avg Check-in | Average check-in time of all today's records |

### Weekly Overview Chart

- Bar chart showing 7-day attendance trend
- Stacked bars: Present (green) + Late (yellow)
- Uses date-fns for date calculations

### Recent Activity Feed

- Latest check-ins/check-outs
- Recent leave requests
- Sorted by timestamp

---

## Feature Visibility System

Admins can control which features are visible to employees via the Settings page.

### Controllable Features

- Assets
- Leaves
- Reconciliation
- Reports
- Locations

---

## File Structure

```
src/
├── components/
│   ├── attendance/      # Check-in card component
│   ├── dashboard/       # Admin & Employee dashboards
│   ├── layout/          # Sidebar, navigation
│   └── ui/              # Shadcn UI components
├── contexts/
│   └── AuthContext.tsx  # Authentication state
├── hooks/
│   ├── useAttendance.ts # Attendance logic & shift detection
│   └── use-toast.ts     # Toast notifications
├── pages/
│   ├── Index.tsx        # Main dashboard
│   ├── Attendance.tsx   # Attendance history
│   ├── Employees.tsx    # Employee management
│   ├── Shifts.tsx       # Shift configuration
│   ├── Leaves.tsx       # Leave management
│   ├── Assets.tsx       # Asset management
│   ├── Reports.tsx      # Reporting & export
│   ├── Settings.tsx     # App settings
│   └── ...
├── integrations/
│   └── supabase/
│       ├── client.ts    # Supabase client
│       └── types.ts     # Generated TypeScript types
└── types/
    └── database.ts      # Local type definitions

supabase/
├── config.toml          # Supabase configuration
├── functions/
│   └── admin-create-user/
│       └── index.ts     # User creation edge function
└── migrations/          # SQL migration files

docs/
├── DATABASE_MIGRATION.md
└── SYSTEM_DOCUMENTATION.md
```

---

## Development Notes

### Time Formatting

All time displays use 12-hour format (e.g., 5:00 PM instead of 17:00).

Helper function:
```typescript
const formatTime24to12 = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number);
  const period = hours >= 12 ? 'PM' : 'AM';
  const displayHours = hours % 12 || 12;
  return `${displayHours}:${minutes.toString().padStart(2, '0')} ${period}`;
};
```

### Dropdown Handling

Shadcn Select components require string values, so "none" is used for unselected states and mapped to `null` when saving.

### API Rate Limiting

Nominatim API (reverse geocoding) has usage limits. The app caches location names by coordinate key to minimize API calls.

---

## Security Considerations

1. **RLS Policies**: All database access controlled at the database level
2. **Admin-only Edge Functions**: Service role key only used server-side
3. **No Public Signup**: Prevents unauthorized account creation
4. **Token Validation**: Edge functions verify caller's admin status

---

## Future Enhancement Ideas

- Push notifications for check-in reminders
- Biometric authentication support
- Overtime calculation
- Public holidays integration
- Multi-tenant support
- Mobile app (React Native)
