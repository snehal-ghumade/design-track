package com.designtrack.repository;

import com.designtrack.model.Room;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface RoomRepository extends JpaRepository<Room, Long> {
    List<Room> findByProjectIdOrderBySortOrderAsc(Long projectId);
}
