
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "ai_usage": {
                  Row: {
                    "at": string,"id": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "at"?: string,"id"?: number,"user_id": string
                  }
                  Update: {
                    "at"?: string,"id"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_usage_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_logs": {
                  Row: {
                    "action": string,"actor_id": string | null,"at": string,"detail": NonNullable<Json>,"entity": string,"entity_id": string | null,"id": number,"room_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"at"?: string,"detail"?: NonNullable<Json>,"entity": string,"entity_id"?: string | null,"id"?: number,"room_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"at"?: string,"detail"?: NonNullable<Json>,"entity"?: string,"entity_id"?: string | null,"id"?: number,"room_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"budgets": {
                  Row: {
                    "amount_paise": number,"category": Database["public"]['Enums']["expense_category"] | null,"created_at": string,"id": string,"period_month": string,"room_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_paise": number,"category"?: Database["public"]['Enums']["expense_category"] | null,"created_at"?: string,"id"?: string,"period_month": string,"room_id": string
                  }
                  Update: {
                    "amount_paise"?: number,"category"?: Database["public"]['Enums']["expense_category"] | null,"created_at"?: string,"id"?: string,"period_month"?: string,"room_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "budgets_room_id_fkey"
      columns: ["room_id"]
isOneToOne: false
      referencedRelation: "rooms"
      referencedColumns: ["id"]
    }
                  ]
                },"expense_items": {
                  Row: {
                    "expense_id": string,"id": string,"kind": string,"name": string,"price_paise": number,"quantity": number,"receipt_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "expense_id": string,"id"?: string,"kind"?: string,"name": string,"price_paise": number,"quantity"?: number,"receipt_id"?: string | null
                  }
                  Update: {
                    "expense_id"?: string,"id"?: string,"kind"?: string,"name"?: string,"price_paise"?: number,"quantity"?: number,"receipt_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "expense_items_expense_id_fkey"
      columns: ["expense_id"]
isOneToOne: false
      referencedRelation: "expenses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expense_items_receipt_id_fkey"
      columns: ["receipt_id"]
isOneToOne: false
      referencedRelation: "expense_receipts"
      referencedColumns: ["id"]
    }
                  ]
                },"expense_participants": {
                  Row: {
                    "expense_id": string,"share_paise": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "expense_id": string,"share_paise": number,"user_id": string
                  }
                  Update: {
                    "expense_id"?: string,"share_paise"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expense_participants_expense_id_fkey"
      columns: ["expense_id"]
isOneToOne: false
      referencedRelation: "expenses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expense_participants_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"expense_receipts": {
                  Row: {
                    "created_at": string,"expense_id": string,"id": string,"image_hash": number | null,"ocr_text": string | null,"storage_path": string,"uploaded_by": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"expense_id": string,"id"?: string,"image_hash"?: number | null,"ocr_text"?: string | null,"storage_path": string,"uploaded_by": string
                  }
                  Update: {
                    "created_at"?: string,"expense_id"?: string,"id"?: string,"image_hash"?: number | null,"ocr_text"?: string | null,"storage_path"?: string,"uploaded_by"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expense_receipts_expense_id_fkey"
      columns: ["expense_id"]
isOneToOne: false
      referencedRelation: "expenses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expense_receipts_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"expense_revisions": {
                  Row: {
                    "after": NonNullable<Json>,"before": NonNullable<Json>,"changed_at": string,"changed_by": string,"expense_id": string,"id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "after": NonNullable<Json>,"before": NonNullable<Json>,"changed_at"?: string,"changed_by": string,"expense_id": string,"id"?: number
                  }
                  Update: {
                    "after"?: NonNullable<Json>,"before"?: NonNullable<Json>,"changed_at"?: string,"changed_by"?: string,"expense_id"?: string,"id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "expense_revisions_changed_by_fkey"
      columns: ["changed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expense_revisions_expense_id_fkey"
      columns: ["expense_id"]
isOneToOne: false
      referencedRelation: "expenses"
      referencedColumns: ["id"]
    }
                  ]
                },"expenses": {
                  Row: {
                    "amount_paise": number,"auto_saved": boolean,"category": Database["public"]['Enums']["expense_category"],"created_at": string,"created_by": string,"deleted_at": string | null,"deleted_by": string | null,"expense_date": string,"id": string,"idempotency_key": string,"merchant": string | null,"name": string,"notes": string | null,"paid_by": string,"room_id": string,"source": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_paise": number,"auto_saved"?: boolean,"category": Database["public"]['Enums']["expense_category"],"created_at"?: string,"created_by": string,"deleted_at"?: string | null,"deleted_by"?: string | null,"expense_date": string,"id"?: string,"idempotency_key": string,"merchant"?: string | null,"name": string,"notes"?: string | null,"paid_by": string,"room_id": string,"source"?: string,"updated_at"?: string
                  }
                  Update: {
                    "amount_paise"?: number,"auto_saved"?: boolean,"category"?: Database["public"]['Enums']["expense_category"],"created_at"?: string,"created_by"?: string,"deleted_at"?: string | null,"deleted_by"?: string | null,"expense_date"?: string,"id"?: string,"idempotency_key"?: string,"merchant"?: string | null,"name"?: string,"notes"?: string | null,"paid_by"?: string,"room_id"?: string,"source"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expenses_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_deleted_by_fkey"
      columns: ["deleted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_paid_by_fkey"
      columns: ["paid_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_room_id_fkey"
      columns: ["room_id"]
isOneToOne: false
      referencedRelation: "rooms"
      referencedColumns: ["id"]
    }
                  ]
                },"member_aliases": {
                  Row: {
                    "alias": string,"created_at": string,"room_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alias": string,"created_at"?: string,"room_id": string,"user_id": string
                  }
                  Update: {
                    "alias"?: string,"created_at"?: string,"room_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "member_aliases_room_id_fkey"
      columns: ["room_id"]
isOneToOne: false
      referencedRelation: "rooms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "member_aliases_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"monthly_settlements": {
                  Row: {
                    "created_at": string,"finalized_at": string | null,"finalized_by": string | null,"generated_by": string | null,"id": string,"input_hash": string,"member_count": number,"period_month": string,"room_id": string,"status": Database["public"]['Enums']["settlement_status"],"total_paise": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"finalized_at"?: string | null,"finalized_by"?: string | null,"generated_by"?: string | null,"id"?: string,"input_hash": string,"member_count": number,"period_month": string,"room_id": string,"status"?: Database["public"]['Enums']["settlement_status"],"total_paise": number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"finalized_at"?: string | null,"finalized_by"?: string | null,"generated_by"?: string | null,"id"?: string,"input_hash"?: string,"member_count"?: number,"period_month"?: string,"room_id"?: string,"status"?: Database["public"]['Enums']["settlement_status"],"total_paise"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "monthly_settlements_finalized_by_fkey"
      columns: ["finalized_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "monthly_settlements_generated_by_fkey"
      columns: ["generated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "monthly_settlements_room_id_fkey"
      columns: ["room_id"]
isOneToOne: false
      referencedRelation: "rooms"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string | null,"created_at": string,"data": NonNullable<Json>,"id": string,"read_at": string | null,"room_id": string | null,"title": string,"type": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"id"?: string,"read_at"?: string | null,"room_id"?: string | null,"title": string,"type": string,"user_id": string
                  }
                  Update: {
                    "body"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"id"?: string,"read_at"?: string | null,"room_id"?: string | null,"title"?: string,"type"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_room_id_fkey"
      columns: ["room_id"]
isOneToOne: false
      referencedRelation: "rooms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profile_private": {
                  Row: {
                    "phone": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "phone"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "phone"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profile_private_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"created_at": string,"deleted_at": string | null,"full_name": string,"id": string,"updated_at": string,"upi_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"full_name": string,"id": string,"updated_at"?: string,"upi_id"?: string | null
                  }
                  Update: {
                    "avatar_path"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"full_name"?: string,"id"?: string,"updated_at"?: string,"upi_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"push_tokens": {
                  Row: {
                    "created_at": string,"platform": string,"token": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"platform"?: string,"token": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"platform"?: string,"token"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_tokens_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"redeem_attempts": {
                  Row: {
                    "at": string,"id": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "at"?: string,"id"?: number,"user_id": string
                  }
                  Update: {
                    "at"?: string,"id"?: number,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"room_invitations": {
                  Row: {
                    "code_hash": string,"created_at": string,"created_by": string,"email": string | null,"expires_at": string,"id": string,"max_uses": number,"revoked_at": string | null,"room_id": string,"use_count": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code_hash": string,"created_at"?: string,"created_by": string,"email"?: string | null,"expires_at": string,"id"?: string,"max_uses"?: number,"revoked_at"?: string | null,"room_id": string,"use_count"?: number
                  }
                  Update: {
                    "code_hash"?: string,"created_at"?: string,"created_by"?: string,"email"?: string | null,"expires_at"?: string,"id"?: string,"max_uses"?: number,"revoked_at"?: string | null,"room_id"?: string,"use_count"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "room_invitations_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "room_invitations_room_id_fkey"
      columns: ["room_id"]
isOneToOne: false
      referencedRelation: "rooms"
      referencedColumns: ["id"]
    }
                  ]
                },"room_members": {
                  Row: {
                    "id": string,"joined_at": string,"left_at": string | null,"quick_add_enabled": boolean,"role": Database["public"]['Enums']["member_role"],"room_id": string,"status": Database["public"]['Enums']["member_status"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"joined_at"?: string,"left_at"?: string | null,"quick_add_enabled"?: boolean,"role"?: Database["public"]['Enums']["member_role"],"room_id": string,"status"?: Database["public"]['Enums']["member_status"],"user_id": string
                  }
                  Update: {
                    "id"?: string,"joined_at"?: string,"left_at"?: string | null,"quick_add_enabled"?: boolean,"role"?: Database["public"]['Enums']["member_role"],"room_id"?: string,"status"?: Database["public"]['Enums']["member_status"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "room_members_room_id_fkey"
      columns: ["room_id"]
isOneToOne: false
      referencedRelation: "rooms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "room_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"rooms": {
                  Row: {
                    "auto_save_limit_paise": number,"created_at": string,"created_by": string,"currency": string,"deleted_at": string | null,"description": string | null,"id": string,"leaderboard_enabled": boolean,"name": string,"status": string,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auto_save_limit_paise"?: number,"created_at"?: string,"created_by": string,"currency"?: string,"deleted_at"?: string | null,"description"?: string | null,"id"?: string,"leaderboard_enabled"?: boolean,"name": string,"status"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "auto_save_limit_paise"?: number,"created_at"?: string,"created_by"?: string,"currency"?: string,"deleted_at"?: string | null,"description"?: string | null,"id"?: string,"leaderboard_enabled"?: boolean,"name"?: string,"status"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "rooms_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"settlement_adjustments": {
                  Row: {
                    "created_at": string,"created_by": string,"delta_paise": number,"id": string,"reason": string,"settlement_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by": string,"delta_paise": number,"id"?: string,"reason": string,"settlement_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string,"delta_paise"?: number,"id"?: string,"reason"?: string,"settlement_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "settlement_adjustments_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "settlement_adjustments_settlement_id_fkey"
      columns: ["settlement_id"]
isOneToOne: false
      referencedRelation: "monthly_settlements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "settlement_adjustments_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"settlement_balances": {
                  Row: {
                    "net_paise": number,"owed_paise": number,"paid_paise": number,"settlement_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "net_paise": number,"owed_paise": number,"paid_paise": number,"settlement_id": string,"user_id": string
                  }
                  Update: {
                    "net_paise"?: number,"owed_paise"?: number,"paid_paise"?: number,"settlement_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "settlement_balances_settlement_id_fkey"
      columns: ["settlement_id"]
isOneToOne: false
      referencedRelation: "monthly_settlements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "settlement_balances_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"settlement_payments": {
                  Row: {
                    "amount_paise": number,"confirmed_at": string | null,"confirmed_by": string | null,"created_at": string,"id": string,"marked_by": string,"method": string,"proof_path": string | null,"transaction_id": string,"upi_ref": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_paise": number,"confirmed_at"?: string | null,"confirmed_by"?: string | null,"created_at"?: string,"id"?: string,"marked_by": string,"method": string,"proof_path"?: string | null,"transaction_id": string,"upi_ref"?: string | null
                  }
                  Update: {
                    "amount_paise"?: number,"confirmed_at"?: string | null,"confirmed_by"?: string | null,"created_at"?: string,"id"?: string,"marked_by"?: string,"method"?: string,"proof_path"?: string | null,"transaction_id"?: string,"upi_ref"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "settlement_payments_confirmed_by_fkey"
      columns: ["confirmed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "settlement_payments_marked_by_fkey"
      columns: ["marked_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "settlement_payments_transaction_id_fkey"
      columns: ["transaction_id"]
isOneToOne: false
      referencedRelation: "settlement_transactions"
      referencedColumns: ["id"]
    }
                  ]
                },"settlement_transactions": {
                  Row: {
                    "amount_paise": number,"created_at": string,"from_user": string,"id": string,"settlement_id": string,"status": Database["public"]['Enums']["transfer_status"],"to_user": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_paise": number,"created_at"?: string,"from_user": string,"id"?: string,"settlement_id": string,"status"?: Database["public"]['Enums']["transfer_status"],"to_user": string
                  }
                  Update: {
                    "amount_paise"?: number,"created_at"?: string,"from_user"?: string,"id"?: string,"settlement_id"?: string,"status"?: Database["public"]['Enums']["transfer_status"],"to_user"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "settlement_transactions_from_user_fkey"
      columns: ["from_user"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "settlement_transactions_settlement_id_fkey"
      columns: ["settlement_id"]
isOneToOne: false
      referencedRelation: "monthly_settlements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "settlement_transactions_to_user_fkey"
      columns: ["to_user"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"user_preferences": {
                  Row: {
                    "default_room_id": string | null,"notifications": NonNullable<Json>,"theme": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "default_room_id"?: string | null,"notifications"?: NonNullable<Json>,"theme"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "default_room_id"?: string | null,"notifications"?: NonNullable<Json>,"theme"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_preferences_default_room_id_fkey"
      columns: ["default_room_id"]
isOneToOne: false
      referencedRelation: "rooms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_preferences_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "add_member_alias":
{ Args: { "p_alias": string,"p_room": string }; Returns: undefined
                           },
"ai_rate_check":
{ Args: { "p_limit"?: number }; Returns: boolean
                           },
"can_edit_expense":
{ Args: { "p_expense": string }; Returns: boolean
                           },
"clear_budget":
{ Args: { "p_category": Database["public"]['Enums']["expense_category"],"p_month": string,"p_room": string }; Returns: undefined
                           },
"compute_shares":
{ Args: { "p_amount": number,"p_expense": string,"p_participants": (string)[] }; Returns: {
              "share_paise": number,"user_id": string
            }[]
                           },
"confirm_payment":
{ Args: { "p_payment": string }; Returns: undefined
                           },
"create_invitation":
{ Args: { "p_email"?: string,"p_max_uses"?: number,"p_room": string,"p_ttl_hours"?: number }; Returns: string
                           },
"create_room":
{ Args: { "p_description"?: string,"p_name": string,"p_timezone"?: string }; Returns: string
                           },
"delete_expense":
{ Args: { "p_expense": string }; Returns: undefined
                           },
"finalize_settlement":
{ Args: { "p_settlement": string }; Returns: undefined
                           },
"find_duplicate_expense":
{ Args: { "p_amount_paise": number,"p_date": string,"p_image_hash": number,"p_merchant": string,"p_name": string,"p_paid_by": string,"p_room": string }; Returns: {
              "amount_paise": number,"expense_date": string,"expense_id": string,"name": string,"reason": string
            }[]
                           },
"generate_settlement":
{ Args: { "p_month": string,"p_room": string }; Returns: string
                           },
"is_room_admin":
{ Args: { "p_room": string }; Returns: boolean
                           },
"is_room_member":
{ Args: { "p_room": string }; Returns: boolean
                           },
"leave_room":
{ Args: { "p_room": string }; Returns: undefined
                           },
"mark_payment_sent":
{ Args: { "p_amount_paise": number,"p_method": string,"p_transaction": string,"p_upi_ref"?: string }; Returns: string
                           },
"name_of":
{ Args: { "p_user": string }; Returns: string
                           },
"normalize_text":
{ Args: { "p": string }; Returns: string
                           },
"notify":
{ Args: { "p_body": string,"p_data": Json,"p_group": string,"p_room": string,"p_title": string,"p_type": string,"p_user": string }; Returns: undefined
                           },
"path_scope_id":
{ Args: { "p_name": string }; Returns: string
                           },
"redeem_invitation":
{ Args: { "p_code": string }; Returns: string
                           },
"refresh_settlement_status":
{ Args: { "p_transaction": string }; Returns: undefined
                           },
"reject_auto_expense":
{ Args: { "p_expense": string }; Returns: undefined
                           },
"reject_payment":
{ Args: { "p_payment": string }; Returns: undefined
                           },
"remove_member":
{ Args: { "p_room": string,"p_user": string }; Returns: undefined
                           },
"remove_member_alias":
{ Args: { "p_alias": string,"p_room": string }; Returns: undefined
                           },
"require_user":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"restore_expense":
{ Args: { "p_expense": string }; Returns: undefined
                           },
"revoke_invitation":
{ Args: { "p_invitation": string }; Returns: undefined
                           },
"room_analytics":
{ Args: { "p_month": string,"p_room": string }; Returns: Json
                           },
"room_leaderboard":
{ Args: { "p_month": string,"p_room": string }; Returns: Json
                           },
"rupee_text":
{ Args: { "p_paise": number }; Returns: string
                           },
"save_expense":
{ Args: { "p_amount_paise": number,"p_category": Database["public"]['Enums']["expense_category"],"p_date": string,"p_expense": string,"p_idempotency_key": string,"p_merchant": string,"p_name": string,"p_notes": string,"p_paid_by": string,"p_participants": (string)[],"p_room": string,"p_source": string }; Returns: string
                           },
"save_expense_auto":
{ Args: { "p_amount_paise": number,"p_category": Database["public"]['Enums']["expense_category"],"p_confirmed_large"?: boolean,"p_date": string,"p_force_duplicate"?: boolean,"p_idempotency_key": string,"p_image_hash"?: number,"p_merchant": string,"p_name": string,"p_notes": string,"p_paid_by": string,"p_participants": (string)[],"p_room": string,"p_source": string }; Returns: Json
                           },
"set_budget":
{ Args: { "p_amount_paise": number,"p_category": Database["public"]['Enums']["expense_category"],"p_month": string,"p_room": string }; Returns: undefined
                           },
"set_member_role":
{ Args: { "p_role": Database["public"]['Enums']["member_role"],"p_room": string,"p_user": string }; Returns: undefined
                           },
"set_quick_add":
{ Args: { "p_enabled": boolean,"p_room": string }; Returns: undefined
                           },
"settlement_input_hash":
{ Args: { "p_month": string,"p_room": string }; Returns: string
                           },
"settlement_ledger":
{ Args: { "p_month": string,"p_room": string }; Returns: {
              "owed_paise": number,"paid_paise": number,"user_id": string
            }[]
                           },
"shares_room_with":
{ Args: { "p_user": string }; Returns: boolean
                           },
"write_audit":
{ Args: { "p_action": string,"p_detail": Json,"p_entity": string,"p_entity_id": string,"p_room": string }; Returns: undefined
                           }
          }
          Enums: {
            "expense_category": "groceries"|"electricity"|"water"|"internet"|"rent"|"gas"|"cleaning"|"furniture"|"entertainment"|"others","member_role": "admin"|"member","member_status": "active"|"left"|"removed","settlement_status": "draft"|"pending"|"partially_paid"|"paid"|"disputed","transfer_status": "pending"|"payer_marked"|"confirmed"|"rejected"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "expense_category": ["groceries", "electricity", "water", "internet", "rent", "gas", "cleaning", "furniture", "entertainment", "others"],"member_role": ["admin", "member"],"member_status": ["active", "left", "removed"],"settlement_status": ["draft", "pending", "partially_paid", "paid", "disputed"],"transfer_status": ["pending", "payer_marked", "confirmed", "rejected"]
          }
        }
} as const
