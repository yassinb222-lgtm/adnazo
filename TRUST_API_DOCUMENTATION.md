# Trust API Documentation (Phase 15.0)

All endpoints JWT-protected unless noted. Base: `/api`

## Reviews

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/reviews/:userId` | Public | Get user reviews + reputation |
| POST | `/reviews` | JWT | Create review |
| PUT | `/reviews/:reviewId` | JWT | Edit own review |
| DELETE | `/reviews/:reviewId` | JWT | Soft-delete review |
| POST | `/reviews/:reviewId/replies` | JWT | Reply to review |
| POST | `/reviews/:reviewId/flag` | JWT | Flag for moderation |

### POST /reviews body
```json
{
  "target_user_id": 123,
  "rating": 5,
  "review_text": "Great seller",
  "review_type": "seller",
  "reviewer_role": "buyer"
}
```

## Disputes

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/disputes` | JWT | Open dispute |
| GET | `/disputes` | JWT | List user disputes |
| GET | `/disputes/:id` | JWT | Get dispute + evidence |
| PUT | `/disputes/:id` | JWT | Update dispute |
| POST | `/disputes/:id/evidence` | JWT | Upload evidence |
| POST | `/disputes/:id/escalate` | JWT | Escalate dispute |
| POST | `/disputes/:id/resolve` | Admin | Admin resolution |

## Trust Dashboard

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/trust/dashboard/me` | JWT | Full user trust dashboard |
| GET | `/trust/dashboard/:userId` | JWT | Public trust summary |
| GET | `/trust/dashboard/admin/overview` | Admin | Platform trust stats |
| GET | `/trust/dashboard/admin/fraud` | Admin | Active fraud flags |
| GET | `/trust/dashboard/admin/disputes` | Admin | All disputes |

**Status:** ✅ Documented
