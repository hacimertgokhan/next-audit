# @hacimertgokhan/next-audit

A lightweight TypeScript library for Next.js to audit backend requests automatically using decorators.

## Features
- **Easy Integration**: Simply add the `@Audit()` decorator to your controller methods.
- **Automated Logging**: Captures method, URL, status code, execution duration, and IP.
- **Data Tracking**: Automatically records `old_value` (for DELETE) and `new_value` (for POST/PUT/PATCH).
- **MySQL Support**: Built-in adapter for MySQL storage.

## Installation

```bash
npm install @hacimertgokhan/next-audit mysql2 reflect-metadata
```

## Configuration

Create a `audit.conf.ts` file in your project root:

```typescript
export default {
  database: {
    url: process.env.DATABASE_URL, 
  },
  
  tableName: 'audit_logs', 
  debug: false
};
```

## Usage

Use the decorator in your Next.js API route class methods:

```typescript
import { Audit } from '@hacimertgokhan/next-audit';
import { NextRequest, NextResponse } from 'next/server';

class UserController {
  
  @Audit()
  async createUser(req: NextRequest) {
    const data = await req.json();
    
    return NextResponse.json({ id: 1, ...data });
  }

  @Audit()
  async deleteUser(req: NextRequest) {
    
    return NextResponse.json({ success: true });
  }
}
```

## License
ISC
