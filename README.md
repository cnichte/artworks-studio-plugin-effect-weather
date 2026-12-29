# Scene Weather

Independent rain and flying-particle providers.
Both consume the shared environment clock and segment wind and preserve separate
seeds, areas and resource limits.

Weather covers the full surrounding segment and may also cross the reserved building
site. Spatially budgeted generation distributes particles throughout the segment;
the shared renderer recycles them at their individual spawn locations, not at the
world origin.
