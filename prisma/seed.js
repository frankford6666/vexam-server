import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // Create categories
  const categories = [
    { name: 'Action', slug: 'action', description: 'Fast-paced action games' },
    { name: 'Adventure', slug: 'adventure', description: 'Story-driven adventures' },
    { name: 'Puzzle', slug: 'puzzle', description: 'Brain-teasing puzzles' },
    { name: 'Strategy', slug: 'strategy', description: 'Strategic thinking games' },
    { name: 'Card Games', slug: 'card-games', description: 'Classic and modern card games' },
    { name: 'Arcade', slug: 'arcade', description: 'Classic arcade style games' },
    { name: 'Casual', slug: 'casual', description: 'Easy to pick up and play' },
    { name: 'Indie', slug: 'indie', description: 'Independent developer games' },
  ];

  for (const category of categories) {
    await prisma.category.upsert({
      where: { slug: category.slug },
      update: {},
      create: category,
    });
  }

  // Create admin user
  const adminPassword = await bcrypt.hash('admin123', 12);
  const admin = await prisma.user.upsert({
    where: { email: 'admin@deveam.com' },
    update: {},
    create: {
      username: 'admin',
      email: 'admin@deveam.com',
      passwordHash: adminPassword,
      displayName: 'Deveam Admin',
      role: 'ADMIN',
      level: 100,
      xp: 999999,
    },
  });

  // Create developer user
  const devPassword = await bcrypt.hash('developer123', 12);
  const developer = await prisma.user.upsert({
    where: { email: 'developer@deveam.com' },
    update: {},
    create: {
      username: 'deveam_games',
      email: 'developer@deveam.com',
      passwordHash: devPassword,
      displayName: 'Deveam Games Studio',
      role: 'DEVELOPER',
      level: 50,
      xp: 50000,
    },
  });

  // Create test user
  const userPassword = await bcrypt.hash('user123', 12);
  const testUser = await prisma.user.upsert({
    where: { email: 'user@deveam.com' },
    update: {},
    create: {
      username: 'gamer123',
      email: 'user@deveam.com',
      passwordHash: userPassword,
      displayName: 'Pro Gamer',
      role: 'USER',
      level: 5,
      xp: 1250,
    },
  });

  // Create sample games
  const games = [
    {
      title: 'Durak Classic',
      description: 'The classic Russian card game Durak. Challenge the AI in this traditional game of attack and defense. Use strategy and skill to be the first to discard all your cards!',
      shortDesc: 'Classic Russian card game against AI',
      developerId: developer.id,
      price: 0,
      coverImage: 'https://picsum.photos/seed/durak/460/215',
      bannerImage: 'https://picsum.photos/seed/durak-banner/1920/620',
      screenshots: JSON.stringify(['https://picsum.photos/seed/durak-1/1280/720', 'https://picsum.photos/seed/durak-2/1280/720']),
      genres: JSON.stringify(['Card Games', 'Strategy']),
      tags: JSON.stringify(['cards', 'classic', 'russian', 'strategy', 'single-player']),
      status: 'APPROVED',
      releaseDate: new Date('2025-12-01'),
      filePath: '/games/durak',
      fileSize: 2048000,
      downloadsCount: 15420,
      ratingAvg: 4.5,
      ratingCount: 234,
    },
    {
      title: 'Solitaire Deluxe',
      description: 'The timeless classic Klondike Solitaire with beautiful graphics and smooth gameplay. Drag and drop cards to build foundations from Ace to King. Track your time and moves!',
      shortDesc: 'Classic Klondike solitaire card game',
      developerId: developer.id,
      price: 0,
      coverImage: 'https://picsum.photos/seed/solitaire/460/215',
      bannerImage: 'https://picsum.photos/seed/solitaire-banner/1920/620',
      screenshots: JSON.stringify(['https://picsum.photos/seed/solitaire-1/1280/720', 'https://picsum.photos/seed/solitaire-2/1280/720']),
      genres: JSON.stringify(['Card Games', 'Puzzle', 'Casual']),
      tags: JSON.stringify(['cards', 'solitaire', 'classic', 'relaxing', 'single-player']),
      status: 'APPROVED',
      releaseDate: new Date('2025-11-15'),
      filePath: '/games/solitaire',
      fileSize: 1536000,
      downloadsCount: 28650,
      ratingAvg: 4.7,
      ratingCount: 456,
    },
    {
      title: 'Minesweeper Pro',
      description: 'The legendary Minesweeper game with three difficulty levels. Use logic to uncover safe squares while avoiding hidden mines. Features flagging, timer, and first-click safety!',
      shortDesc: 'Classic minesweeper with multiple difficulties',
      developerId: developer.id,
      price: 0,
      coverImage: 'https://picsum.photos/seed/minesweeper/460/215',
      bannerImage: 'https://picsum.photos/seed/minesweeper-banner/1920/620',
      screenshots: JSON.stringify(['https://picsum.photos/seed/minesweeper-1/1280/720', 'https://picsum.photos/seed/minesweeper-2/1280/720']),
      genres: JSON.stringify(['Puzzle', 'Casual']),
      tags: JSON.stringify(['puzzle', 'logic', 'classic', 'minesweeper', 'single-player']),
      status: 'APPROVED',
      releaseDate: new Date('2025-10-20'),
      filePath: '/games/minesweeper',
      fileSize: 1024000,
      downloadsCount: 42100,
      ratingAvg: 4.6,
      ratingCount: 678,
    },
    {
      title: 'Snake Arcade',
      description: 'The nostalgic Snake game reimagined! Guide your snake to eat food and grow longer while avoiding walls and your own tail. Features progressive difficulty and high score tracking!',
      shortDesc: 'Classic snake game with modern twist',
      developerId: developer.id,
      price: 0,
      coverImage: 'https://picsum.photos/seed/snake/460/215',
      bannerImage: 'https://picsum.photos/seed/snake-banner/1920/620',
      screenshots: JSON.stringify(['https://picsum.photos/seed/snake-1/1280/720', 'https://picsum.photos/seed/snake-2/1280/720']),
      genres: JSON.stringify(['Arcade', 'Casual']),
      tags: JSON.stringify(['arcade', 'snake', 'classic', 'retro', 'single-player']),
      status: 'APPROVED',
      releaseDate: new Date('2025-09-10'),
      filePath: '/games/snake',
      fileSize: 512000,
      downloadsCount: 35800,
      ratingAvg: 4.4,
      ratingCount: 543,
    },
  ];

  for (const game of games) {
    const existingGame = await prisma.game.findFirst({
      where: { title: game.title, developerId: game.developerId },
    });

    if (!existingGame) {
      await prisma.game.create({ data: game });
    }
  }

  // Add games to test user's library
  const allGames = await prisma.game.findMany({ where: { status: 'APPROVED' } });
  
  for (const game of allGames.slice(0, 2)) {
    await prisma.library.upsert({
      where: {
        userId_gameId: { userId: testUser.id, gameId: game.id },
      },
      update: {},
      create: {
        userId: testUser.id,
        gameId: game.id,
        playTimeMinutes: Math.floor(Math.random() * 120),
        installed: true,
      },
    });
  }

  console.log('✅ Database seeded successfully!');
  console.log('\n📧 Test accounts:');
  console.log('   Admin: admin@deveam.com / admin123');
  console.log('   Developer: developer@deveam.com / developer123');
  console.log('   User: user@deveam.com / user123');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
