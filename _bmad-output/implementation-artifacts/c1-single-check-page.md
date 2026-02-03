# Story C.1: Dark Modern Single-Check UI

**Status**: ready-for-dev

---

## Story

**As a** user of the SSL Certificate Checker,
**I want** a clean, dark-themed interface to check a single URL,
**So that** I can quickly see certificate status with a modern, professional look.

---

## Acceptance Criteria

### AC1: Input Section
- [ ] URL/domain input field with placeholder "Enter domain or URL (e.g., example.com:443)"
- [ ] "Check" button to trigger SSL check
- [ ] Support Enter key to submit
- [ ] Input validation feedback (inline error messages)
- [ ] Disable button while loading

### AC2: Loading State
- [ ] Show loading spinner/animation during check
- [ ] Display "Checking certificate..." message
- [ ] Disable input and button during loading
- [ ] Timeout handling with user feedback (> 10s)

### AC3: Error State
- [ ] Display error card with red/danger styling
- [ ] Show error message from API (e.g., "DNS resolution failed", "Connection timeout")
- [ ] Show error code for debugging
- [ ] "Try Again" button to retry

### AC4: Success Result Card
- [ ] Grade badge prominently displayed:
  - A+/A: Green badge
  - B/C: Yellow/Orange badge (WARN)
  - D/F: Red badge (FAIL)
- [ ] Days left displayed large (e.g., "120 days")
- [ ] Certificate dates: notBefore and notAfter (formatted)
- [ ] Issuer information (Organization, CN)
- [ ] Subject information (CN, Organization)
- [ ] SAN count with expandable list
- [ ] Reasons list with icons (✓ for pass, ⚠ for warn, ✗ for fail)

### AC5: Dark Theme
- [ ] Dark background (e.g., #0a0a0a or #121212)
- [ ] Light text on dark background
- [ ] Accent colors for grades (green, yellow, red)
- [ ] Subtle borders and shadows
- [ ] Consistent color palette throughout

### AC6: Modern Look
- [ ] Clean typography (system fonts or Inter/Geist)
- [ ] Rounded corners on cards and buttons
- [ ] Smooth transitions and hover effects
- [ ] Proper spacing and visual hierarchy
- [ ] Minimalist design, no clutter

### AC7: Responsive Design
- [ ] Mobile-first approach
- [ ] Works on screens 320px and up
- [ ] Card layout adjusts for mobile/tablet/desktop
- [ ] Input and button stack vertically on mobile
- [ ] Touch-friendly tap targets (44px minimum)

### AC8: Accessibility
- [ ] Proper color contrast (WCAG AA)
- [ ] Keyboard navigation support
- [ ] Screen reader friendly (ARIA labels)
- [ ] Focus indicators visible
- [ ] Form labels and error associations

---

## Tasks / Subtasks

- [ ] **Task 1: Create Page Layout** (AC: 1, 5, 6)
  - [ ] Create `src/app/page.tsx` (update existing)
  - [ ] Implement dark theme base styles
  - [ ] Create header with title/logo
  - [ ] Create input section layout
  - [ ] Create result section layout

- [ ] **Task 2: Implement Input Component** (AC: 1, 8)
  - [ ] Create `src/components/UrlInput.tsx`
  - [ ] Input field with placeholder
  - [ ] Check button with loading state
  - [ ] Enter key submission
  - [ ] Validation feedback
  - [ ] Accessibility attributes

- [ ] **Task 3: Implement Loading State** (AC: 2)
  - [ ] Create `src/components/LoadingCard.tsx`
  - [ ] Animated spinner/skeleton
  - [ ] Loading message
  - [ ] Timeout indicator

- [ ] **Task 4: Implement Error State** (AC: 3)
  - [ ] Create `src/components/ErrorCard.tsx`
  - [ ] Error message display
  - [ ] Error code display
  - [ ] Retry button

- [ ] **Task 5: Implement Result Card** (AC: 4, 6)
  - [ ] Create `src/components/ResultCard.tsx`
  - [ ] Grade badge component
  - [ ] Days left display
  - [ ] Certificate details section
  - [ ] Reasons list component

- [ ] **Task 6: Implement Grade Badge** (AC: 4, 5)
  - [ ] Create `src/components/GradeBadge.tsx`
  - [ ] Color coding by grade
  - [ ] Icon/letter display
  - [ ] Tooltip with meaning

- [ ] **Task 7: API Integration** (AC: 1, 2, 3, 4)
  - [ ] Create `src/app/api/check/route.ts`
  - [ ] Integrate A1 (URL normalizer)
  - [ ] Integrate A2 (SSRF guard)
  - [ ] Integrate A3 (TLS fetcher) - stub if not ready
  - [ ] Integrate A4 (Certificate evaluator) - stub if not ready
  - [ ] Return structured response

- [ ] **Task 8: Responsive Styling** (AC: 7)
  - [ ] Mobile breakpoints
  - [ ] Tablet adjustments
  - [ ] Desktop layout
  - [ ] Touch target sizes

- [ ] **Task 9: Polish & Accessibility** (AC: 5, 6, 8)
  - [ ] Final color adjustments
  - [ ] Transitions and animations
  - [ ] ARIA labels
  - [ ] Keyboard navigation testing

---

## Dev Notes

### Architecture Patterns

**Tech Stack:**
- Next.js 14+ with App Router
- TypeScript
- Tailwind CSS v4
- React Server Components + Client Components

**File Locations:**
```
src/
├── app/
│   ├── page.tsx              ← Main page (update)
│   ├── layout.tsx            ← Root layout with dark theme
│   ├── globals.css           ← Global styles
│   └── api/
│       └── check/
│           └── route.ts      ← API endpoint
├── components/
│   ├── UrlInput.tsx          ← Input + button
│   ├── LoadingCard.tsx       ← Loading state
│   ├── ErrorCard.tsx         ← Error display
│   ├── ResultCard.tsx        ← Success result
│   └── GradeBadge.tsx        ← Grade indicator
```

### Design Specifications

**Color Palette (Dark Theme):**
```css
--background: #0a0a0a;
--foreground: #fafafa;
--card: #171717;
--card-border: #262626;
--muted: #737373;
--accent: #3b82f6;

/* Grade Colors */
--grade-a-plus: #22c55e;  /* Green */
--grade-a: #22c55e;       /* Green */
--grade-b: #eab308;       /* Yellow */
--grade-c: #f97316;       /* Orange */
--grade-d: #ef4444;       /* Red */
--grade-f: #dc2626;       /* Dark Red */
```

**Typography:**
```css
font-family: 'Geist', 'Inter', system-ui, sans-serif;
font-size-base: 16px;
font-size-lg: 18px;
font-size-xl: 24px;
font-size-2xl: 32px;
font-size-days: 48px; /* For days left */
```

### Component Specifications

**UrlInput Component:**
```typescript
interface UrlInputProps {
  onSubmit: (url: string) => void
  isLoading: boolean
  error?: string
}
```

**ResultCard Component:**
```typescript
interface ResultCardProps {
  result: {
    grade: 'A+' | 'A' | 'B' | 'C' | 'D' | 'F'
    daysLeft: number
    validFrom: string
    validTo: string
    issuer: {
      CN?: string
      O?: string
    }
    subject: {
      CN?: string
      O?: string
    }
    sanCount: number
    sans: string[]
    reasons: Array<{
      type: 'pass' | 'warn' | 'fail'
      message: string
    }>
  }
}
```

**GradeBadge Component:**
```typescript
interface GradeBadgeProps {
  grade: 'A+' | 'A' | 'B' | 'C' | 'D' | 'F'
  size?: 'sm' | 'md' | 'lg'
}
```

### API Endpoint

**Request:**
```typescript
POST /api/check
Content-Type: application/json

{
  "url": "example.com:443"
}
```

**Success Response:**
```typescript
{
  "success": true,
  "data": {
    "hostname": "example.com",
    "port": 443,
    "grade": "A+",
    "daysLeft": 120,
    "validFrom": "2024-01-15T00:00:00Z",
    "validTo": "2025-01-15T00:00:00Z",
    "issuer": {
      "CN": "DigiCert SHA2 Extended Validation Server CA",
      "O": "DigiCert Inc"
    },
    "subject": {
      "CN": "example.com",
      "O": "Example Inc"
    },
    "sanCount": 3,
    "sans": ["example.com", "www.example.com", "api.example.com"],
    "reasons": [
      { "type": "pass", "message": "Certificate is valid for 120 more days" },
      { "type": "pass", "message": "Hostname matches certificate" }
    ],
    "checkedAt": "2024-06-15T10:30:00Z"
  }
}
```

**Error Response:**
```typescript
{
  "success": false,
  "error": {
    "code": "DNS_FAILED",
    "message": "DNS resolution failed for nonexistent.invalid"
  }
}
```

### UI Mockup (ASCII)

```
┌─────────────────────────────────────────────────────────┐
│                   SSL Certificate Checker                │
│                                                         │
│  ┌─────────────────────────────────────────┐  ┌───────┐ │
│  │ Enter domain (e.g., example.com)        │  │ Check │ │
│  └─────────────────────────────────────────┘  └───────┘ │
│                                                         │
│  ┌─────────────────────────────────────────────────────┐│
│  │  ┌────┐                                             ││
│  │  │ A+ │   example.com                               ││
│  │  └────┘                                             ││
│  │                                                     ││
│  │  ┌──────────────────────────────────────────────┐  ││
│  │  │           120 days                           │  ││
│  │  │           until expiration                   │  ││
│  │  └──────────────────────────────────────────────┘  ││
│  │                                                     ││
│  │  Valid From:  Jan 15, 2024                         ││
│  │  Valid To:    Jan 15, 2025                         ││
│  │                                                     ││
│  │  Issuer:      DigiCert Inc                         ││
│  │  Subject:     example.com                          ││
│  │  SANs:        3 domains                            ││
│  │                                                     ││
│  │  ─────────────────────────────────────────────     ││
│  │  ✓ Certificate is valid for 120 more days          ││
│  │  ✓ Hostname matches certificate                    ││
│  └─────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────┘
```

### Responsive Breakpoints

| Breakpoint | Width | Layout |
|------------|-------|--------|
| Mobile | < 640px | Single column, stacked |
| Tablet | 640px - 1024px | Wider input, same layout |
| Desktop | > 1024px | Centered container, max-width |

### Dependencies on Other Stories

| Story | Dependency | Fallback |
|-------|------------|----------|
| A1 | URL Normalizer | ✅ Done |
| A2 | SSRF Guard | ✅ Done |
| A3 | TLS Fetcher | Stub with mock data |
| A4 | Cert Evaluator | Stub with mock data |

### Stub Data for A3/A4

If A3/A4 not ready, use this mock response:
```typescript
const mockCertResult = {
  grade: 'A+' as const,
  daysLeft: 120,
  validFrom: '2024-01-15T00:00:00Z',
  validTo: '2025-01-15T00:00:00Z',
  issuer: { CN: 'Mock CA', O: 'Mock Issuer Inc' },
  subject: { CN: 'example.com', O: 'Example Inc' },
  sanCount: 2,
  sans: ['example.com', 'www.example.com'],
  reasons: [
    { type: 'pass', message: 'Certificate is valid for 120 more days' },
    { type: 'pass', message: 'Hostname matches certificate' }
  ]
}
```

---

## References

- [Source: epics.md#Story-C1]
- [Dependency: A1, A2 for URL normalization and SSRF check]
- [Dependency: A3, A4 for TLS fetch and evaluation]
- [Tailwind CSS Dark Mode](https://tailwindcss.com/docs/dark-mode)
- [Next.js App Router](https://nextjs.org/docs/app)
- [WCAG Color Contrast](https://www.w3.org/WAI/WCAG21/Understanding/contrast-minimum.html)

---

## Dev Agent Record

### Agent Model Used
_To be filled by dev agent_

### Completion Notes
_To be filled after implementation_

### Files Created/Modified
- [ ] `src/app/page.tsx`
- [ ] `src/app/layout.tsx`
- [ ] `src/app/globals.css`
- [ ] `src/app/api/check/route.ts`
- [ ] `src/components/UrlInput.tsx`
- [ ] `src/components/LoadingCard.tsx`
- [ ] `src/components/ErrorCard.tsx`
- [ ] `src/components/ResultCard.tsx`
- [ ] `src/components/GradeBadge.tsx`
