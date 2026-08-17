-- Migration: add_company_profile_fields
-- Adds profile fields to advertisers table for company profiles

-- Add profile fields to advertisers table
ALTER TABLE advertisers ADD COLUMN description TEXT;
ALTER TABLE advertisers ADD COLUMN country VARCHAR(100);
ALTER TABLE advertisers ADD COLUMN city VARCHAR(100);
ALTER TABLE advertisers ADD COLUMN logo_url TEXT;
</arg_value></tool_call>