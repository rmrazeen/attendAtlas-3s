# Database Migration Guide

This guide covers migrating your AttendAtlas database to another Supabase project or setting up Prisma with PostgreSQL.

## Table of Contents

1. [Database Schema](#database-schema)
2. [Supabase to Supabase Migration](#supabase-to-supabase-migration)
3. [Prisma with PostgreSQL Setup](#prisma-with-postgresql-setup)
4. [Entity Relationship Diagram](#entity-relationship-diagram)

---

## Database Schema

### Enums

```sql
-- Create custom enum types
CREATE TYPE public.app_role AS ENUM ('admin', 'employee');
CREATE TYPE public.attendance_status AS ENUM ('present', 'late');
CREATE TYPE public.leave_status AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE public.reconciliation_status AS ENUM ('pending', 'approved', 'rejected');
```

### Tables

#### 1. profiles

Stores user profile information linked to auth.users.

```sql
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  full_name TEXT,
  shift_start TEXT NOT NULL DEFAULT '09:00:00',
  shift_end TEXT NOT NULL DEFAULT '18:00:00',
  shift_id UUID REFERENCES public.shifts(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Users can view all profiles" ON public.profiles FOR SELECT USING (true);
CREATE POLICY "Users can update their own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "Admins can update all profiles" ON public.profiles FOR UPDATE USING (
  EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin')
);
```

#### 2. user_roles

Stores user roles for RBAC.

```sql
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL DEFAULT 'employee',
  UNIQUE(user_id)
);

-- Enable RLS
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Users can view their own role" ON public.user_roles FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins can manage all roles" ON public.user_roles FOR ALL USING (
  EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin')
);
```

#### 3. shifts

Stores shift schedules with timing thresholds.

```sql
CREATE TABLE public.shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  late_threshold_minutes INTEGER NOT NULL DEFAULT 15,
  early_leave_threshold_minutes INTEGER NOT NULL DEFAULT 15,
  transition_window_minutes INTEGER NOT NULL DEFAULT 30,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.shifts ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Everyone can view shifts" ON public.shifts FOR SELECT USING (true);
CREATE POLICY "Admins can manage shifts" ON public.shifts FOR ALL USING (
  EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin')
);
```

#### 4. employee_shifts

Junction table for multi-shift assignment.

```sql
CREATE TABLE public.employee_shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  shift_id UUID NOT NULL REFERENCES public.shifts(id) ON DELETE CASCADE,
  priority INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(employee_id, shift_id)
);

-- Enable RLS
ALTER TABLE public.employee_shifts ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Admins can manage all employee shifts" ON public.employee_shifts FOR ALL USING (
  EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin')
);
CREATE POLICY "Employees can view their own shift assignments" ON public.employee_shifts FOR SELECT USING (employee_id = auth.uid());

-- Indexes
CREATE INDEX idx_employee_shifts_employee_id ON public.employee_shifts(employee_id);
CREATE INDEX idx_employee_shifts_shift_id ON public.employee_shifts(shift_id);
```

#### 5. attendance

Stores daily attendance records.

```sql
CREATE TABLE public.attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  check_in TIMESTAMPTZ NOT NULL DEFAULT now(),
  check_out TIMESTAMPTZ,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  status public.attendance_status NOT NULL DEFAULT 'present',
  reconciliation_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Users can view their own attendance" ON public.attendance FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own attendance" ON public.attendance FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admins can view all attendance" ON public.attendance FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin')
);
CREATE POLICY "Admins can manage all attendance" ON public.attendance FOR ALL USING (
  EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin')
);
```

#### 6. leaves

Stores leave requests.

```sql
CREATE TABLE public.leaves (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  reason TEXT,
  status public.leave_status NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.leaves ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Users can view their own leaves" ON public.leaves FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can create their own leaves" ON public.leaves FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admins can manage all leaves" ON public.leaves FOR ALL USING (
  EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin')
);
```

#### 7. assets

Stores company assets.

```sql
CREATE TABLE public.assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  serial_number TEXT NOT NULL,
  assigned_to UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.assets ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Everyone can view assets" ON public.assets FOR SELECT USING (true);
CREATE POLICY "Admins can manage assets" ON public.assets FOR ALL USING (
  EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin')
);
```

#### 8. office_locations

Stores office locations for geofencing.

```sql
CREATE TABLE public.office_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  radius_meters INTEGER NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.office_locations ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Everyone can view office locations" ON public.office_locations FOR SELECT USING (true);
CREATE POLICY "Admins can manage office locations" ON public.office_locations FOR ALL USING (
  EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin')
);
```

#### 9. reconciliation_requests

Stores attendance reconciliation requests.

```sql
CREATE TABLE public.reconciliation_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  attendance_id UUID REFERENCES public.attendance(id) ON DELETE SET NULL,
  request_date DATE NOT NULL,
  request_type TEXT NOT NULL,
  reason TEXT NOT NULL,
  check_in_time TIME,
  check_out_time TIME,
  status public.reconciliation_status NOT NULL DEFAULT 'pending',
  admin_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.reconciliation_requests ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Users can view their own requests" ON public.reconciliation_requests FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can create their own requests" ON public.reconciliation_requests FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admins can manage all requests" ON public.reconciliation_requests FOR ALL USING (
  EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin')
);
```

#### 10. feature_permissions

Controls feature visibility.

```sql
CREATE TABLE public.feature_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  feature_key TEXT NOT NULL UNIQUE,
  feature_name TEXT NOT NULL,
  is_visible_to_employees BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.feature_permissions ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Everyone can view permissions" ON public.feature_permissions FOR SELECT USING (true);
CREATE POLICY "Admins can manage permissions" ON public.feature_permissions FOR ALL USING (
  EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin')
);
```

#### 11. app_settings

Stores application-wide settings.

```sql
CREATE TABLE public.app_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT NOT NULL UNIQUE,
  value JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Everyone can view settings" ON public.app_settings FOR SELECT USING (true);
CREATE POLICY "Admins can manage settings" ON public.app_settings FOR ALL USING (
  EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin')
);
```

### Database Functions

```sql
-- Check if user has a specific role
CREATE OR REPLACE FUNCTION public.has_role(_role public.app_role, _user_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Ensure default admin exists
CREATE OR REPLACE FUNCTION public.ensure_default_admin()
RETURNS void AS $$
BEGIN
  -- Implementation specific to your setup
END;
$$ LANGUAGE plpgsql;
```

---

## Supabase to Supabase Migration

### Option 1: Using pg_dump and pg_restore (Recommended)

1. **Get database connection strings**

   Source project:
   ```
   Settings → Database → Connection string → URI
   ```

2. **Export data using pg_dump**

   ```bash
   # Export schema and data
   pg_dump "postgresql://postgres:[PASSWORD]@db.[PROJECT_REF].supabase.co:5432/postgres" \
     --no-owner \
     --no-acl \
     --schema=public \
     --data-only \
     -F c \
     -f backup.dump
   ```

3. **Import to new Supabase project**

   ```bash
   # First, run all migrations on the new project to create the schema
   # Then import data
   pg_restore -d "postgresql://postgres:[NEW_PASSWORD]@db.[NEW_PROJECT_REF].supabase.co:5432/postgres" \
     --no-owner \
     --no-acl \
     --data-only \
     backup.dump
   ```

### Option 2: Using Supabase CLI

1. **Install Supabase CLI**

   ```bash
   npm install -g supabase
   ```

2. **Link to source project**

   ```bash
   supabase link --project-ref [SOURCE_PROJECT_REF]
   ```

3. **Pull schema**

   ```bash
   supabase db pull
   ```

4. **Export data as CSV**

   Use the Supabase dashboard Table Editor to export each table as CSV.

5. **Link to new project and push**

   ```bash
   supabase link --project-ref [NEW_PROJECT_REF]
   supabase db push
   ```

6. **Import CSV data**

   Use the Table Editor in the new project to import CSV files.

### Option 3: Manual Table Export/Import

1. Go to Table Editor in Supabase Dashboard
2. For each table, click "Export" → "Export as CSV"
3. In the new project, create tables using migrations
4. Import CSV files using Table Editor "Import" feature

### Migrating Auth Users

Auth users cannot be directly migrated. Options:

1. **Password Reset Flow**: Users can reset passwords on new system
2. **Admin API**: Use Supabase Admin API to create users (without passwords)
3. **Custom Migration Script**: Export user emails and invite them to new system

---

## Prisma with PostgreSQL Setup

### 1. Initialize Prisma

```bash
npm install prisma @prisma/client
npx prisma init
```

### 2. Configure Database Connection

Create or update `.env`:

```env
DATABASE_URL="postgresql://username:password@localhost:5432/attendatlas"
```

### 3. Prisma Schema

Create `prisma/schema.prisma`:

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum AppRole {
  admin
  employee
}

enum AttendanceStatus {
  present
  late
}

enum LeaveStatus {
  pending
  approved
  rejected
}

enum ReconciliationStatus {
  pending
  approved
  rejected
}

model Profile {
  id          String    @id @default(uuid())
  email       String?
  fullName    String?   @map("full_name")
  shiftStart  String    @default("09:00:00") @map("shift_start")
  shiftEnd    String    @default("18:00:00") @map("shift_end")
  shiftId     String?   @map("shift_id")
  createdAt   DateTime  @default(now()) @map("created_at")
  updatedAt   DateTime  @updatedAt @map("updated_at")

  shift           Shift?          @relation(fields: [shiftId], references: [id])
  userRoles       UserRole[]
  assets          Asset[]
  attendance      Attendance[]
  leaves          Leave[]
  reconciliations ReconciliationRequest[]
  employeeShifts  EmployeeShift[]

  @@map("profiles")
}

model UserRole {
  id     String  @id @default(uuid())
  userId String  @map("user_id")
  role   AppRole @default(employee)

  profile Profile @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([userId])
  @@map("user_roles")
}

model Shift {
  id                       String   @id @default(uuid())
  name                     String
  startTime                String   @map("start_time")
  endTime                  String   @map("end_time")
  lateThresholdMinutes     Int      @default(15) @map("late_threshold_minutes")
  earlyLeaveThresholdMinutes Int    @default(15) @map("early_leave_threshold_minutes")
  transitionWindowMinutes  Int      @default(30) @map("transition_window_minutes")
  isActive                 Boolean  @default(true) @map("is_active")
  createdAt                DateTime @default(now()) @map("created_at")
  updatedAt                DateTime @updatedAt @map("updated_at")

  profiles       Profile[]
  employeeShifts EmployeeShift[]

  @@map("shifts")
}

model EmployeeShift {
  id         String   @id @default(uuid())
  employeeId String   @map("employee_id")
  shiftId    String   @map("shift_id")
  priority   Int      @default(1)
  createdAt  DateTime @default(now()) @map("created_at")

  employee Profile @relation(fields: [employeeId], references: [id], onDelete: Cascade)
  shift    Shift   @relation(fields: [shiftId], references: [id], onDelete: Cascade)

  @@unique([employeeId, shiftId])
  @@index([employeeId])
  @@index([shiftId])
  @@map("employee_shifts")
}

model Attendance {
  id                 String           @id @default(uuid())
  userId             String           @map("user_id")
  checkIn            DateTime         @default(now()) @map("check_in")
  checkOut           DateTime?        @map("check_out")
  latitude           Float?
  longitude          Float?
  status             AttendanceStatus @default(present)
  reconciliationNote String?          @map("reconciliation_note")
  createdAt          DateTime         @default(now()) @map("created_at")

  profile         Profile                 @relation(fields: [userId], references: [id], onDelete: Cascade)
  reconciliations ReconciliationRequest[]

  @@map("attendance")
}

model Leave {
  id        String      @id @default(uuid())
  userId    String      @map("user_id")
  startDate DateTime    @map("start_date")
  endDate   DateTime    @map("end_date")
  reason    String?
  status    LeaveStatus @default(pending)
  createdAt DateTime    @default(now()) @map("created_at")
  updatedAt DateTime    @updatedAt @map("updated_at")

  profile Profile @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@map("leaves")
}

model Asset {
  id           String   @id @default(uuid())
  name         String
  serialNumber String   @map("serial_number")
  assignedTo   String?  @map("assigned_to")
  createdAt    DateTime @default(now()) @map("created_at")
  updatedAt    DateTime @updatedAt @map("updated_at")

  profile Profile? @relation(fields: [assignedTo], references: [id], onDelete: SetNull)

  @@map("assets")
}

model OfficeLocation {
  id           String   @id @default(uuid())
  name         String
  latitude     Float
  longitude    Float
  radiusMeters Int      @default(100) @map("radius_meters")
  isActive     Boolean  @default(true) @map("is_active")
  createdAt    DateTime @default(now()) @map("created_at")

  @@map("office_locations")
}

model ReconciliationRequest {
  id           String               @id @default(uuid())
  userId       String               @map("user_id")
  attendanceId String?              @map("attendance_id")
  requestDate  DateTime             @map("request_date")
  requestType  String               @map("request_type")
  reason       String
  checkInTime  String?              @map("check_in_time")
  checkOutTime String?              @map("check_out_time")
  status       ReconciliationStatus @default(pending)
  adminNote    String?              @map("admin_note")
  createdAt    DateTime             @default(now()) @map("created_at")
  updatedAt    DateTime             @updatedAt @map("updated_at")

  profile    Profile     @relation(fields: [userId], references: [id], onDelete: Cascade)
  attendance Attendance? @relation(fields: [attendanceId], references: [id], onDelete: SetNull)

  @@map("reconciliation_requests")
}

model FeaturePermission {
  id                   String   @id @default(uuid())
  featureKey           String   @unique @map("feature_key")
  featureName          String   @map("feature_name")
  isVisibleToEmployees Boolean  @default(true) @map("is_visible_to_employees")
  createdAt            DateTime @default(now()) @map("created_at")
  updatedAt            DateTime @updatedAt @map("updated_at")

  @@map("feature_permissions")
}

model AppSetting {
  id        String   @id @default(uuid())
  key       String   @unique
  value     Json
  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@map("app_settings")
}
```

### 4. Generate Prisma Client

```bash
npx prisma generate
```

### 5. Run Migrations

```bash
# Create migration from schema
npx prisma migrate dev --name init

# Apply to production
npx prisma migrate deploy
```

### 6. Using Prisma Client

```typescript
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Example: Fetch all employees with their shifts
async function getEmployeesWithShifts() {
  return prisma.profile.findMany({
    include: {
      shift: true,
      employeeShifts: {
        include: {
          shift: true
        },
        orderBy: {
          priority: 'asc'
        }
      },
      userRoles: true
    }
  });
}

// Example: Create attendance record
async function checkIn(userId: string, latitude: number, longitude: number) {
  return prisma.attendance.create({
    data: {
      userId,
      latitude,
      longitude,
      status: 'present'
    }
  });
}
```

---

## Entity Relationship Diagram

```mermaid
erDiagram
    profiles ||--o{ user_roles : has
    profiles ||--o{ attendance : records
    profiles ||--o{ leaves : requests
    profiles ||--o{ assets : assigned
    profiles ||--o{ reconciliation_requests : submits
    profiles ||--o{ employee_shifts : has
    profiles }o--|| shifts : "primary shift"
    
    shifts ||--o{ employee_shifts : assigned_to
    
    attendance ||--o{ reconciliation_requests : references

    profiles {
        uuid id PK
        text email
        text full_name
        text shift_start
        text shift_end
        uuid shift_id FK
        timestamp created_at
        timestamp updated_at
    }

    user_roles {
        uuid id PK
        uuid user_id FK
        app_role role
    }

    shifts {
        uuid id PK
        text name
        time start_time
        time end_time
        int late_threshold_minutes
        int early_leave_threshold_minutes
        int transition_window_minutes
        boolean is_active
        timestamp created_at
        timestamp updated_at
    }

    employee_shifts {
        uuid id PK
        uuid employee_id FK
        uuid shift_id FK
        int priority
        timestamp created_at
    }

    attendance {
        uuid id PK
        uuid user_id FK
        timestamp check_in
        timestamp check_out
        float latitude
        float longitude
        attendance_status status
        text reconciliation_note
        timestamp created_at
    }

    leaves {
        uuid id PK
        uuid user_id FK
        date start_date
        date end_date
        text reason
        leave_status status
        timestamp created_at
        timestamp updated_at
    }

    assets {
        uuid id PK
        text name
        text serial_number
        uuid assigned_to FK
        timestamp created_at
        timestamp updated_at
    }

    office_locations {
        uuid id PK
        text name
        float latitude
        float longitude
        int radius_meters
        boolean is_active
        timestamp created_at
    }

    reconciliation_requests {
        uuid id PK
        uuid user_id FK
        uuid attendance_id FK
        date request_date
        text request_type
        text reason
        time check_in_time
        time check_out_time
        reconciliation_status status
        text admin_note
        timestamp created_at
        timestamp updated_at
    }

    feature_permissions {
        uuid id PK
        text feature_key
        text feature_name
        boolean is_visible_to_employees
        timestamp created_at
        timestamp updated_at
    }

    app_settings {
        uuid id PK
        text key
        jsonb value
        timestamp created_at
        timestamp updated_at
    }
```

---

## Quick Reference

### Export Commands

```bash
# Full database backup (schema + data)
pg_dump $DATABASE_URL --no-owner --no-acl -F c -f full_backup.dump

# Data only
pg_dump $DATABASE_URL --no-owner --no-acl --data-only -F c -f data_only.dump

# Specific table
pg_dump $DATABASE_URL --no-owner --no-acl -t public.attendance -F c -f attendance.dump
```

### Import Commands

```bash
# Restore full backup
pg_restore -d $NEW_DATABASE_URL --no-owner --no-acl full_backup.dump

# Restore data only
pg_restore -d $NEW_DATABASE_URL --no-owner --no-acl --data-only data_only.dump
```

### Prisma Commands

```bash
# Generate client
npx prisma generate

# Create migration
npx prisma migrate dev --name migration_name

# Apply migrations
npx prisma migrate deploy

# Reset database
npx prisma migrate reset

# Open Prisma Studio
npx prisma studio
```
