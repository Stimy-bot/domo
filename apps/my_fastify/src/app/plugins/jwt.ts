// apps/my_fastify/src/app/plugins/jwt.ts
import { Audience, loadEnv } from '@domo/constants';
import { createSigner, createVerifier } from 'fast-jwt';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';

const { JWT_SECRET, JWT_REFRESH_SECRET } = loadEnv();

const defaultAudience = [Audience.User, Audience.Admin, Audience.SuperAdmin];

export default fp(async (fastify: FastifyInstance) => {
  const accessSigner = createSigner({
    key: JWT_SECRET,
    expiresIn: 15 * 60 * 1000,
    aud: defaultAudience,
  });

  const refreshSigner = createSigner({
    key: JWT_REFRESH_SECRET,
    expiresIn: 30 * 24 * 60 * 60 * 1000,
    aud: defaultAudience,
  });

  const defaultVerifier = createVerifier({
    key: JWT_SECRET,
    allowedAud: defaultAudience,
  });

  // Type-safe implementation matching FastifyInstance['jwt'] exactly
  const jwtService: NonNullable<FastifyInstance['jwt']> = {
    signToken(payload, options) {
      const clean = JSON.parse(JSON.stringify(payload));

      if (options?.secret || options?.expiresIn) {
        const customSigner = createSigner({
          key: options.secret || JWT_SECRET,
          expiresIn: options.expiresIn,
          aud: defaultAudience,
        });
        return customSigner(clean);
      }

      if (
        payload &&
        typeof payload === 'object' &&
        'sessionId' in payload &&
        !('userId' in payload)
      ) {
        return refreshSigner(clean);
      }

      return accessSigner(clean);
    },

    verifyToken(token, options) {
      try {
        const verifier = options?.secret
          ? createVerifier({
              key: options.secret,
              allowedAud: defaultAudience,
            })
          : defaultVerifier;

        return { payload: verifier(token) };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Token verification failed';
        return { error: message };
      }
    },
  };

  fastify.decorate('jwt', jwtService);

  fastify.decorate('authenticate', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const raw = request.headers.authorization;
      const token = raw?.startsWith('Bearer ') ? raw.slice(7) : raw;

      if (!token) {
        return reply.code(401).send({ error: 'Missing token' });
      }

      const verify = fastify.jwt?.verifyToken;
      if (!verify) {
        return reply.code(500).send({ error: 'JWT plugin not initialized' });
      }

      const { payload, error } = verify(token);
      if (error || !payload) {
        return reply.code(401).send({ error: error ?? 'Invalid token' });
      }

      request.user = payload as typeof request.user;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Authentication failed';
      return reply.code(401).send({ error: message });
    }
  });
});
