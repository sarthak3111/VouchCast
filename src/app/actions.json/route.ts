import { NextResponse } from 'next/server';

const HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: HEADERS });
}

export async function GET() {
  return NextResponse.json(
    {
      rules: [
        {
          pathPattern: '/api/actions/**',
          apiPath: '/api/actions/**',
        },
        {
          pathPattern: '/tip',
          apiPath: '/api/actions/tip',
        },
      ],
    },
    { status: 200, headers: HEADERS }
  );
}
